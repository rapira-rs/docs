---
title: 打包应用
description: "将 PHP 应用打包为独立的 Rapira 可执行文件，并从内存中的 /app VFS 或提取目录运行。"
---

`rapira pack` 命令将 PHP 应用目录及其 `rapira.toml` 嵌入到 `rapira` 可执行文件的副本中。不带参数运行打包的可执行文件，即可直接从内存中的 `/app` 虚拟文件系统（VFS）提供应用服务，无需将文件提取到磁盘。

当运行环境需要文件位于磁盘上或运行在 PHP 8.4 上时，可传入 `--extract-dir` 或设置 `RAPIRA_EXTRACT_DIR`，将应用包提取一次并从磁盘运行。

## 创建打包的可执行文件

打包包含 `rapira.toml` 和 PHP 文件的应用目录：

```bash
rapira pack . -o dist/my-app
```

不带参数运行生成的可执行文件：

```bash
./dist/my-app
```

`rapira pack` 接受以下参数和选项：

| 选项 | 默认值 | 含义 |
| --- | --- | --- |
| `APP_DIR` | 必填 | 包含 PHP 应用和 `rapira.toml` 的目录。 |
| `-o, --output <PATH>` | 必填 | 打包的可执行文件的输出路径。Rapira 会以原子方式写入并将权限设为 `0755`。 |
| `--base <BINARY>` | 当前运行的 `rapira` | 用于嵌入应用包的未打包 `rapira` 可执行文件。 |
| `--config <REL>` | `rapira.toml` | 相对于 `APP_DIR` 的 `rapira.toml` 路径。 |
| `--php-ini <REL>` | 未设置 | 相对于 `APP_DIR` 的可选 `php.ini` 路径。 |
| `--level <1..=22>` | `3` | 嵌入负载的 Zstd 压缩级别。 |

Rapira 会在写入二进制文件前验证 `rapira.toml`，并要求其中包含 `[http]` 或 `[grpc]` 表。如果设置了 `--php-ini`，该文件必须作为普通文件存在于 `APP_DIR` 内。

如果 `--output` 位于 `APP_DIR` 内，Rapira 会自动跳过该输出文件，防止二进制文件将自身打包。Rapira 拒绝重新打包已打包的可执行文件；从已打包的可执行文件运行 `pack` 时，请通过 `--base` 传入未打包的 `rapira` 二进制文件。

## 支持的目标平台与应用包限制

`rapira pack` 支持 Linux 上的 **64 位 ELF** 可执行文件和 macOS 上的 **64 位小端序 Mach-O** 可执行文件。不支持 Windows PE 可执行文件。

在 macOS 上，Rapira 将应用包放置在 `__LINKEDIT` 中 `LC_CODE_SIGNATURE` 之前的位置，并写入 ad-hoc SHA-256 代码签名，使二进制文件无需额外的签名步骤即可运行。Rapira 使 `LC_SYMTAB` 与签名边界保持对齐，从而使 `codesign --force` 保留嵌入的应用包。

应用包格式适用以下规则和限制：

- **最大清单大小**：64 MiB。
- **最大未压缩负载**：1 GiB。
- **完整性校验**：Rapira 在解码应用包时验证未压缩负载的长度和 SHA-256 摘要。
- **路径与元数据**：所有文件路径和符号链接目标都必须是有效的 UTF-8。Rapira 会保留文件修改时间和权限位（`0777`）。
- **符号链接**：支持保持在 `APP_DIR` 内的相对符号链接（最大链接深度为 40）。绝对符号链接以及逃逸出 `APP_DIR` 的链接会在 `pack` 和解码期间失败。
- **特殊文件**：拒绝 FIFO、套接字和设备节点。

## 内存中的 `/app` VFS {#vfs}

在不带 `--extract-dir` 或 `RAPIRA_EXTRACT_DIR` 的情况下运行打包的可执行文件时，Rapira 会在内存中将应用包挂载到 `/app`，并启动 `/app/<config>`。`/app/...` 和 `file:///app/...` 路径都会在 VFS 内部解析。

> [!NOTE]
> 内存 VFS 需要 **PHP 8.5 或更高版本**。在 PHP 8.4 上，不带 `--extract-dir` 或 `RAPIRA_EXTRACT_DIR` 运行打包的可执行文件会以退出码 `1` 退出。

`/app` 之外的路径以及非 `file` 流协议（例如 `php://`、`phar://` 和 `http://`）会原样透传给 PHP 和主机文件系统。

### 只读文件系统

`/app` VFS 是严格只读的。VFS 的 stat 会去掉写权限位（`mode & 0555`），并且对于 `/app` 内的路径，`is_writable()`、`is_writeable()` 和 `SplFileInfo::isWritable()` 均返回 `false`。

当目标位于 `/app` 时，以下写入、元数据和链接操作会因 `EROFS`（`Read-only file system`）而失败：

- 使用写入模式（`w`、`a`、`x`、`c` 或 `+`）打开文件，或调用 `file_put_contents()`。
- 当源路径或目标路径位于 `/app` 内时调用 `unlink()`、`mkdir()`、`rmdir()` 和 `rename()`。
- `touch()`、`chmod()`、`chown()`、`lchown()`、`chgrp()` 和 `lchgrp()`。
- 当链接目标位置位于 `/app` 内时调用 `symlink()`（允许在主机上创建指向 `/app/...` 的符号链接）。
- 当目标或链接位于 `/app` 内时调用 `link()`。

请将日志、session、缓存和上传文件等运行时文件写入可写的主机目录（例如 `/tmp`）或外部存储。

### 工作目录、`include_path` 和 `open_basedir`

每个 worker 启动时都会将线程本地的 VFS 工作目录设为其 `/app` 入口脚本所在的目录。`getcwd()` 返回 `/app` 下的虚拟路径，`chdir()` 可在 `/app` 目录和主机目录之间切换。

`include`、`require`、`include_once`、`require_once` 以及启用 `use_include_path` 的 `fopen()` 会相对于 VFS 工作目录解析相对路径，不会将 `.` 泄漏到主机进程目录。`include_path` 中显式指定的主机目录仍在主机文件系统中解析。

PHP `open_basedir` 限制适用于 VFS 文件打开、`stat` 内置函数、`copy()`、`linkinfo()`、目录读取、`glob()`、`glob://`、`GlobIterator`、`realpath()`、`readlink()`、`chdir()`、`SplFileInfo` 和 `SplFileObject`。

### 支持的 PHP API 和子进程

VFS 挂钩覆盖普通文件流（`fopen`、`file_get_contents`、`parse_ini_file`、`fseek`、`feof`、使用 `LOCK_SH` 或 `LOCK_UN` 的共享 `flock`）、`stat` 函数、`copy`、`linkinfo`、目录迭代（`opendir`、`scandir`、`DirectoryIterator`、`FilesystemIterator`、`RecursiveDirectoryIterator`）、`realpath`、`readlink`、`SplFileInfo`、`SplFileObject` 以及 `glob()` / `glob://` / `GlobIterator`（`GLOB_MARK`、`GLOB_NOSORT`、`GLOB_NOCHECK`、`GLOB_NOESCAPE`、`GLOB_BRACE`、`GLOB_ONLYDIR`）。独占锁 `flock(..., LOCK_EX)` 在 VFS 流上会以 `EROFS` 失败。

`/app` VFS 仅存在于 Rapira 和 PHP 内部。通过 `proc_open()`、`exec()` 或原生扩展启动的子进程看不到 `/app`；它们只能看到主机文件系统，并继承主机进程的工作目录。

## 配置、静态文件和 `sendFile()`

嵌入的 `rapira.toml` 中的相对路径以 `/app/<config>` 所在目录为基准解析。以下键直接从 `/app` VFS 读取：

- `http.pool.entrypoint` 和 `grpc.pool.entrypoint`
- `http.static.root`
- `http.sendfile.root`
- `grpc.descriptor_set`（当设置为文件路径而非 HTTP(S) URL 时）
- `grpc.auth.tokens_file`

以下设置始终使用主机文件系统，且必须指向可写的主机路径：

- `http.uploads.dir`（默认为主机临时目录）
- `server.pidfile`
- `[http]`、`[grpc]` 和 `[observability]` 中的 `unix:` 监听套接字

当 `http.static.root` 指向 `/app` 下时，[静态文件中间件](/zh/docs/static-files)会直接从内存提供不可变的 VFS 字节数据，无需磁盘系统调用，也不受磁盘文件缓存限制（1 秒 TTL、单文件 256 KiB 上限、总计 16 MiB 上限）。

在 Dispatcher 模式下，[`Exchange::sendFile()`](/zh/docs/dispatcher#发送文件) 会相对于 VFS 工作目录解析 `/app` 根目录和相对路径，并直接从 VFS 内存流式传输字节。VFS 根目录与主机根目录严格隔离：`/app` 根目录会拒绝主机路径，主机根目录也会拒绝 `/app` 路径。

## `php.ini` 与 OPcache {#php-ini-opcache}

当 `PHPRC` 未设置或为空时，打包的可执行文件会忽略主机 `php.ini` 文件和 `PHP_INI_SCAN_DIR`：

- 如果传入了 `--php-ini <REL>`，Rapira 会加载该嵌入文件（在 VFS 模式下内联加载，或在 `--extract-dir` 模式下从提取出的文件加载）。
- 如果省略了 `--php-ini`，PHP 会使用其内置默认值（加上 Rapira 默认的 `display_errors=0` 和 `log_errors=1`）。

当 `PHPRC` 已设置且非空时，主机的 `PHPRC` 和 `PHP_INI_SCAN_DIR` 会覆盖嵌入的 `php.ini`。

在 VFS 模式下，Rapira 会在 OPcache 初始化前自动配置 OPcache：

- 全局设置 `opcache.validate_timestamps = 0`、`opcache.validate_permission = 0`、`opcache.file_update_protection = 0` 和 `opcache.revalidate_path = 1`。
- 在 `opcache.preload` 运行之前安装所有 VFS 函数、`glob://` 和 SPL 挂钩，因此位于 `/app` 内的预加载脚本可以正常工作。
- 将应用包清单的 SHA-256 摘要混入 `zend_system_id`，使不同打包版本之间的 `opcache.file_cache` 条目不会发生冲突。

> [!NOTE]
> 在启用 OPcache 时，所有线程池中运行超过 1 个 worker 需要 PHP 8.4.29、8.5.14、8.6.1 或更高版本。PHP 8.5 和 PHP 8.6 默认启用 OPcache。在较旧的补丁发布（例如 PHP 8.6.0）上，除非将 worker 总数设为 `1`，或在 `--php-ini` 中或通过 `PHPRC` 设置 `opcache.enable = 0`，否则启动会失败。

由于 `/app` VFS 在内存中是不可变的，重载（`SIGUSR2` 或 `SIGHUP`）会回收应用并重置 OPcache 内存，但保留同一个应用包。要部署新的应用代码，请替换并重启打包的可执行文件。

## 使用 `--extract-dir` 提取到磁盘 {#extract-dir}

要从磁盘而不是内存 VFS 运行打包的可执行文件，请传入 `--extract-dir <DIR>` 或设置 `RAPIRA_EXTRACT_DIR`：

```bash
./my-app --extract-dir /var/cache/my-app
```

```bash
RAPIRA_EXTRACT_DIR=/var/cache/my-app ./my-app
```

`--extract-dir` 优先于 `RAPIRA_EXTRACT_DIR`。空的 `RAPIRA_EXTRACT_DIR` 值会被忽略。

Rapira 会将应用包原子地提取到 `<DIR>/<first-16-hex-of-manifest-sha256>/`。如果该目录已包含该应用包的 `rapira.toml`，Rapira 会直接复用它而不会重写文件。新的应用包版本会获得不同的哈希目录。

`--extract-dir` 适用于 PHP 8.4、PHP 8.5 和 PHP 8.6。它仅在不带子命令运行打包的可执行文件时生效；将 `--extract-dir` 与 `serve`、`pack` 或未打包的二进制文件一起使用会以退出码 `1` 退出。

## 在容器中运行打包后的二进制文件

在构建阶段打包应用，并仅将打包后的二进制文件复制到 [Distroless 镜像](/zh/docs/intro/installation#distroless)中。最终镜像不需要 `/app` 目录：

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6 AS builder
WORKDIR /src
COPY . /src
# 在此处安装 Composer 依赖并预热框架缓存。
RUN rapira pack /src -o /usr/local/bin/my-app

FROM ghcr.io/rapira-rs/rapira:php8.6-distroless
COPY --from=builder /usr/local/bin/my-app /usr/local/bin/my-app
ENTRYPOINT ["/usr/local/bin/my-app"]
CMD []
```

使用 `--init`、只读根文件系统和可写的 `/tmp` 挂载运行容器：

```bash
docker run --init --read-only --tmpfs /tmp:rw,mode=1777 -p 8000:8000 my-app
```

对于 [Laravel](/zh/docs/frameworks/laravel) 和 [Symfony](/zh/docs/frameworks/symfony) 等框架，请在运行 `rapira pack` 之前预热配置、路由和模板缓存，将日志输出到 `stderr`，并将运行时缓存、session 和队列配置为使用 `/tmp` 或外部存储。

<section class="faq-section">
<details class="faq-item">
<summary>打包的可执行文件还能运行 <code>serve</code> 或 <code>pack</code> 吗？</summary>
<div class="faq-answer">

可以。运行 `./my-app serve /path/to/rapira.toml` 会忽略嵌入的应用包，并按该外部配置文件提供服务。运行 `./my-app pack` 需要 `--base <CLEAN_BIN>`，因为 Rapira 拒绝重新打包已打包的可执行文件。

</div>
</details>
<details class="faq-item">
<summary><code>rapira pack</code> 会打包 <code>libphp.so</code> 吗？</summary>
<div class="faq-answer">

`rapira pack` 将应用目录嵌入到基础 `rapira` 可执行文件中，不会打包外部共享库。请配合 `--base` 使用[静态 Linux 发布二进制文件](/zh/docs/intro/installation/#static-linux)，将 PHP 和你的应用一起嵌入单个自包含文件。如果基础 `rapira` 二进制文件动态链接到 `libphp.so`，请在主机上保留匹配的 `libphp.so`，或使用匹配的 `ghcr.io/rapira-rs/rapira` 容器镜像。

</div>
</details>
</section>
