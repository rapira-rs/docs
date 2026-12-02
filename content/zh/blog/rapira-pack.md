---
title: "使用 rapira pack 将 PHP 应用打包为单个二进制文件"
date: 2026-12-02
description: "将 PHP 应用嵌入 Rapira 可执行文件中，并从内存中的 /app VFS 提供服务，附带基准测试数据与实际使用场景。"
author: Rapira Team
image: /blog/rapira-pack/preview.jpg
imageDark: /blog/rapira-pack/preview-dark.jpg
---

部署 PHP 应用通常意味着随应用分发 `vendor/` 中的数千个文件、让构建与运行时的路径保持一致，并防止代码树被意外写入。在 Rapira 0.10 中，`rapira pack` 会将应用目录、`rapira.toml` 以及可选的 `php.ini` 嵌入到 `rapira` 可执行文件的副本中。不带参数运行输出的二进制文件，Rapira 即可直接从内存中的 `/app` 虚拟文件系统（VFS）提供应用服务，无需将文件提取到磁盘。

> [!NOTE]
> `rapira pack` 需要 Rapira 0.10 或更高版本，支持 64 位 ELF（Linux）和 64 位 Mach-O（macOS）。内存中的 `/app` VFS 需要 PHP 8.5 或更高版本；在 PHP 8.4 上，请使用 `--extract-dir` 或 `RAPIRA_EXTRACT_DIR` 运行同一个二进制文件。

## 工作原理

只需一条命令即可打包应用目录，随后直接运行生成的可执行文件：

```bash
rapira pack . -o dist/my-app --php-ini php.ini
./dist/my-app
```

`rapira pack` 会归档应用根目录内的普通文件、目录、权限、修改时间和相对符号链接，并使用 Zstd 压缩及 SHA-256 负载摘要。在 macOS 上，它会将应用包嵌入 `__LINKEDIT` 中并写入 ad-hoc SHA-256 签名，使二进制文件无需额外的签名步骤即可运行。

启动时，Rapira 会校验负载并在内存中将应用包挂载到 `/app`：

- **PHP SAPI VFS**：PHP 通过挂钩的文件流、`include` 与 `require`、`stat`、目录迭代器、`glob()`、`SplFileInfo` 和 `open_basedir` 读取 `/app`。`/app` 之外的路径及其他流协议（`php://`、`phar://`、`http://`）会原样透传给主机文件系统。
- **只读代码树**：`/app` 内的所有写入、元数据修改或链接操作均会因 `EROFS` 而失败，且 `is_writable()` 返回 `false`。
- **直接从内存提供服务**：当 `http.static.root` 或 `http.sendfile.root` 指向 `/app` 下时，Rapira 直接从 VFS 内存流式传输不可变字节数据，无需磁盘系统调用。
- **OPcache 就绪**：VFS 模式会全局设置 `opcache.validate_timestamps = 0`，并将应用包清单哈希混入 `zend_system_id`，使不同发布版本之间的 `opcache.file_cache` 条目不会发生冲突。

如果运行环境需要文件位于磁盘上，可传入 `--extract-dir <DIR>` 或设置 `RAPIRA_EXTRACT_DIR`。Rapira 会将其原子地提取到以哈希命名的目录中，并在后续启动时直接复用。

## 基准测试数据

我们已经在 [Laravel Rust 对比 PHP Chirper 基准测试](/zh/blog/laravel-rust-benchmark/)（单 vCPU、MySQL 8.4、启用 gzip）以及基于 PHP 8.6.1-dev ZTS 的 VFS 微基准测试中使用了打包的 `/app` VFS 二进制文件。

| 工作负载 | 测量结果 | 说明 |
| --- | ---: | --- |
| `rapira-symfony` 打包二进制文件 / 镜像 | `14.94 MiB` / `192 MB` | Symfony 8.2 + Doctrine；Swoole 为 `622 MB`（镜像体积 `-69%`） |
| `rapira-symfony` 吞吐上限（`1 vCPU`） | `2,912.5 RPS`（`0.00%` 失败率） | `2,000 RPS` 下 p50 `0.807 ms` / p99 `1.714 ms`；峰值内存 `93.85 MiB` |
| `rapira-laravel` 打包二进制文件 / 镜像 | `18.09 MiB` / `196 MB` | Laravel 13.42 + Octane；FrankenPHP 为 `691 MB`（镜像体积 `-72%`） |
| `rapira-laravel` 峰值内存（`ramp2k`） | `126.93 MiB` | 在相同的 Laravel 代码上较 FrankenPHP（`249.10 MiB`）`-49%` |
| `static-4k`（`/app` VFS 对比已缓存磁盘） | `866,097 req/s` | 较优化的磁盘缓存（`767,597 req/s`）`+12.8%`，IO CPU 为 `6.96 us/req` |
| PHP VFS 读取（`read` / `stat` / `glob`） | `603k` / `464k` / `534k req/s` | `/app` VFS 内部零磁盘 I/O |
| 启动延迟（7 次运行中位数） | `39.64 ms` | 内存 VFS（冷启动 `--extract-dir` 为 `66.72 ms`，热启动为 `17.07 ms`） |

压缩率在完整框架目录树上同样实用：包含 2,763 个文件的 Symfony 8.1 应用（原始大小 `10.4 MB`）压缩后为 `2.14 MB`，而 `74 MB` 的 Laravel 13.44 目录树压缩后为 `14.3 MB`。

## 使用场景

- **极简 Distroless 容器**：在构建阶段运行 Composer、预热框架缓存并调用 `rapira pack`，然后将单个可执行文件复制到 `ghcr.io/rapira-rs/rapira:php8.6-distroless`。最终镜像没有 `/app` 目录，并可使用 `--read-only --tmpfs /tmp:rw,mode=1777` 运行。
- **单制品虚拟机与边缘部署**：分发一个带有经过校验的 SHA-256 应用包的已签名二进制文件，无需在主机之间同步数千个 PHP 文件和符号链接。
- **不可变的生产代码**：由于 `/app` 会以 `EROFS` 拒绝所有写入操作，被攻破的请求无法篡改磁盘上的 PHP 源文件，而日志、session、缓存和上传文件则隔离存放在 `/tmp` 或外部存储中。
- **自包含的内部服务**：将 Symfony、Laravel 或原生 PHP API 与其 `rapira.toml` 和 `php.ini` 打包在一起，任何运维人员都可以直接通过 `./my-app` 启动它。

## 为什么使用 `rapira pack`

- **更小的制品与更快的拉取速度**：Zstd 可将 PHP 与 vendor 目录树压缩约 5:1，同时 Distroless 镜像去除了 shell 工具和未打包的源码层。
- **应用读取零磁盘 I/O**：静态资源、`Exchange::sendFile()` 和 PHP 脚本读取均直接来自不可变内存。
- **隔离的配置**：嵌入的 `rapira.toml` 和 `--php-ini` 随二进制文件一同发布，同时运维人员仍可在运行时通过 `PHPRC` 覆盖 PHP 设置。
- **清晰的运维边界**：代码在 `/app` 内保持只读，而可写路径（`http.uploads.dir`、`server.pidfile`、`/tmp`、外部缓存）则保持明确配置。

请注意，`rapira pack` 会将应用嵌入基础 `rapira` 二进制文件中，不会打包外部共享库；当基础二进制文件动态链接到 `libphp.so` 时，请将其与匹配的 `libphp.so` 一起运行，或在匹配的 `ghcr.io/rapira-rs/rapira` 容器镜像中运行。

实现细节请参阅 [`rapira-rs/rapira#351`](https://github.com/rapira-rs/rapira/pull/351)，打包二进制文件的完整测试配置请参阅 [Laravel Rust vs PHP 基准测试](/zh/blog/laravel-rust-benchmark/)。
