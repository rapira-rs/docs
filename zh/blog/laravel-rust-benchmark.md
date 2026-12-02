---
title: "Laravel Rust 对比 PHP：瓶颈真的是 PHP 吗？"
date: 2026-12-02
description: "我们在 Rapira VFS、Swoole 和 FrankenPHP 上对 Laravel Rust（含 Caddy 与不含 Caddy）、Symfony 和 Laravel PHP 运行了 Chirper 基准测试。"
author: Rapira Team
image: /blog/laravel-rust-benchmark/preview.jpg
imageDark: /blog/laravel-rust-benchmark/preview-dark.jpg
---

# Laravel Rust 对比 PHP：瓶颈真的是 PHP 吗？

Laravel 发布了 [Laravel for Rust](https://laravel.com/blog/introducing-laravel-for-rust)，并附带了单 vCPU 上的 [Chirper 基准测试](https://laravel.com/blog/laravel-rust-benchmark)。在该测试中，Laravel Rust 达到 `1,774 RPS`，而使用 Octane 与 FrankenPHP 的 Laravel PHP 为 `97 RPS`。单看这组数据，Rust 与 PHP 之间似乎存在 18 倍的语言差距。

随后，[`ihxnnxs/laravel-symfony-benchmarking`](https://github.com/ihxnnxs/laravel-symfony-benchmarking)（[文章](https://x.com/ihxnnxs/status/2127921376707166231)）在 Swoole 上加入了采用 Doctrine 标量水合的 Symfony 8.2，并在测试脚本 `2,000 RPS` 的上限处追平了 Laravel Rust。我们想验证 PHP 本身是否是瓶颈，并测试 Rapira 在同一负载下的表现。我们在同一台主机上运行了全部六种配置，并将爬坡上限提高到 `5,000 RPS`，以测出每个技术栈的真实饱和点。

## 测试环境

全部六种配置连接同一个 MySQL 8.4 数据库结构，包含 10 位作者和 200 条 chirp 记录。`k6` 脚本保持了 [`laravel/laravel-framework-benchmarking-2026`](https://github.com/laravel/laravel-framework-benchmarking-2026) 的流量配比。请求按 50% 最新列表（`GET /api/v1/chirps`）、20% 下一页、10% 上一页和 20% 详情页（`GET /api/v1/chirps/{id}`）分配。每个响应都必须通过 JSON 结构校验、`Content-Encoding: gzip` 以及 `Vary: Accept-Encoding` 检查。

Laravel 官方基准测试在 Laravel Cloud 上运行 `chirper-laravel-rust serve`，由 Cloudflare 在单 vCPU 容器外部完成 gzip 压缩。为了在本地 Docker 中保持未修改的 `k6` gzip 检查，`ihxnnxs/laravel-symfony-benchmarking` 在 `laravel-rust` 前面加入了 Caddy（`caddy-laravel-rust`）。我们保留了 `caddy-laravel-rust` 以对应原仓库，并新增了基于同一 `laravel-rust` `0.1.0` 代码、使用进程内 `tower-http` gzip 且不带 Caddy 的 `axum-laravel-rust`。

- **主机**：AMD Ryzen 9 9950X3D，Linux x86_64，Podman 6.2.0，`k6` 2.4.0 绑定在宿主机 16 至 23 号核心。
- **容器**：每次运行一个被测对象，限制为 `--cpus=1 --memory=4g`，位于独立桥接网络中，访问同样限制为 `--cpus=1 --memory=4g` 的 `mysql:8.4`。
- **测试配置**：`steady60`（50 RPS 持续 60 秒）、`ramp2k`（180 秒内从 1 爬坡至 2,000 RPS）和 `ramp5k`（对在 `ramp2k` 中达到 1,800 RPS 的对象，180 秒内从 1 爬坡至 5,000 RPS）。
- **评分方式**：使用上游 [`score.py`](https://github.com/ihxnnxs/laravel-symfony-benchmarking/blob/2c9c17e177f68c537047ca7507f46085f375c507/symfony-swoole/score.py)，在爬坡测试中取无失败请求的最高 10 秒窗口，在稳态测试中取吞吐最高的 10 秒窗口。

::: info Rapira 测试版本
两个 Rapira 对象均使用 `feat/app-vfs` 分支（`217b0dd6`）的开发构建，链接 PHP `8.5.14-dev` ZTS（`pdo_mysql`、`mbstring`、OPcache）。`rapira pack` 将每个应用打包为独立的内存 `/app` VFS 可执行文件，运行时镜像中不包含 `/app` 目录。两个 Rapira 对象均运行在 [dispatcher 模式](/zh/docs/execution-modes) 下，并启用内置 Rust gzip 压缩（`min_size = 1`，`gzip_level = 6`）。
:::

| 被测对象 | 技术栈与配置 | 镜像大小 |
| --- | --- | ---: |
| `rapira-symfony` | Symfony 8.2.0，Doctrine 3.8（`scalar`），PHP 8.5.14-dev ZTS，JIT `64M`，2 个 worker，`max_requests = 10000`，VFS 二进制（`14.94 MiB`） | 192 MB |
| `swoole-symfony` | Symfony 8.2.0，Doctrine 3.8（`scalar`），PHP 8.5 NTS，JIT `64M`，Swoole 6.2.6（`base`），2 个 worker，1 个 reactor，`max_requests = 10000` | 622 MB |
| `rapira-laravel` | Laravel 13.42.0，Octane 2.24.0，[`rapira/laravel`](/zh/docs/frameworks/laravel) 0.1.1，PHP 8.5.14-dev ZTS，关闭 JIT，4 个 worker，`max_requests = 500`，VFS 二进制（`18.09 MiB`） | 196 MB |
| `frankenphp-laravel` | Laravel 13.42.0，Octane 2.24.0，FrankenPHP，PHP 8.5，关闭 JIT，4 个 worker，`max_requests = 500`，Caddy gzip | 691 MB |
| `axum-laravel-rust` | `laravel-rust` 0.1.0，MySQL（`DB_MAX_CONNECTIONS=20`），thin LTO，进程内 `tower-http` gzip（`SizeAbove(1)`），无 Caddy | 118 MB |
| `caddy-laravel-rust` | `laravel-rust` 0.1.0，MySQL（`DB_MAX_CONNECTIONS=20`），thin LTO，Caddy gzip 代理（上游 `ihxnnxs` 配置） | 169 MB |

我们在每个 Rapira 对象与其上游对照对象之间保持了相同的 worker 数量、`max_requests`、压缩参数和 JIT 设置。`rapira-symfony` 对齐 `swoole-symfony`，`rapira-laravel` 对齐 `frankenphp-laravel`。

## 测试结果

### 稳态负载（`50 RPS`，60 秒）

六个对象在 50 RPS 下均以零错误完成了 100% 的请求。

| 被测对象 | p50 (ms) | p95 (ms) | p99 (ms) | 峰值内存 (MiB) |
| --- | ---: | ---: | ---: | ---: |
| `rapira-symfony` | 1.230 | 1.780 | 1.978 | 66.75 |
| `swoole-symfony` | 1.171 | 1.831 | 2.322 | 57.54 |
| `axum-laravel-rust` | 1.153 | 1.801 | 2.231 | 19.13 |
| `caddy-laravel-rust` | 1.353 | 2.043 | 2.211 | 39.68 |
| `rapira-laravel` | 6.707 | 8.405 | 9.733 | 117.78 |
| `frankenphp-laravel` | 6.846 | 8.945 | 11.024 | 125.41 |

### 爬坡至 `2,000 RPS`（180 秒）

四个对象以零失败和零丢弃迭代完成了 100% 的请求。两个 Laravel PHP 对象均在约 `190 RPS` 处饱和。

| 被测对象 | 最佳 10s RPS | p50 (ms) | p95 (ms) | p99 (ms) | 总 HTTP 失败率 | 峰值内存 (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `rapira-symfony` | 1,944.0 | 0.807 | 1.221 | 1.714 | 0.00% | 65.80 |
| `swoole-symfony` | 1,944.0 | 0.782 | 1.577 | 2.139 | 0.00% | 58.10 |
| `axum-laravel-rust` | 1,944.0 | 1.074 | 1.785 | 3.120 | 0.00% | 18.66 |
| `caddy-laravel-rust` | 1,944.1 | 1.068 | 1.641 | 2.754 | 0.00% | 42.24 |
| `rapira-laravel` | 191.2 | 1,164.968 | 2,049.931 | 2,144.127 | 59.69% | 126.93 |
| `frankenphp-laravel` | 189.2 | 1,132.585 | 2,121.628 | 2,206.197 | 69.78% | 249.10 |

### 上限测试至 `5,000 RPS`（180 秒）

我们对四个高速对象继续爬坡至 `5,000 RPS`，以测量各自在单 vCPU 上的饱和点。

| 被测对象 | 最佳 10s RPS | 零丢弃峰值 | 最佳窗口 p50 / p95 / p99 (ms) | 总 HTTP 失败率 | 峰值内存 (MiB) |
| --- | ---: | --- | --- | ---: | ---: |
| `swoole-symfony` | 3,430.0 | 3,193.7 RPS（p99 `4.46 ms`） | 392.81 / 550.45 / 2,009.49 | 0.05% (189 / 406,098) | 145.82 |
| `rapira-symfony` | 2,912.5 | 2,638.2 RPS（p99 `2.20 ms`） | 224.78 / 449.33 / 494.28 | 0.00% (0 / 371,582) | 93.85 |
| `axum-laravel-rust` | 2,638.4 | 2,638.4 RPS（p99 `12.10 ms`） | 1.25 / 4.38 / 12.10 | 0.00% (0 / 332,160) | 162.98 |
| `caddy-laravel-rust` | 2,082.6 | 2,082.6 RPS（p99 `14.15 ms`） | 1.07 / 5.10 / 14.15 | 0.00% (0 / 280,649) | 523.28 |

## 测试发现

- **ORM 开销主导了 Laravel PHP**：`rapira-laravel`（`191.2 RPS`）和 `frankenphp-laravel`（`189.2 RPS`）碰到了相同的 CPU 上限。Eloquent 模型水合、`toArray()` 转换以及每页列表的三次数据库查询消耗了大部分 CPU 时间。从 FrankenPHP 切换到 Rapira VFS 后，峰值内存降低了 49%（`126.93` 对比 `249.10 MiB`），爬坡总失败率也更低（`59.69%` 对比 `69.78%`）。同时容器镜像从 `691 MB` 缩小到 `196 MB`。从 `rapira-laravel` 配置切换到 `rapira-symfony` 配置（Symfony、Doctrine 标量水合、JIT、2 个 worker）后，吞吐量提升了 `15.2x`（从 `191.2` 到 `2,912.5 RPS`）。
- **单 vCPU 容器内 Caddy 代理的代价**：移除 Caddy 并改用进程内 `tower-http` 压缩后，`laravel-rust` 的峰值吞吐量提升了 27%（从 `2,082.6` 到 `2,638.4 RPS`）。稳态内存下降了 52%（`39.68` 降至 `19.13 MiB`），`ramp5k` 峰值内存下降了 69%（`523.28` 降至 `162.98 MiB`）。容器镜像也从 `169 MB` 缩小到 `118 MB`。在单 vCPU 容器内放入第二个代理进程会引入回环网络 I/O 和 CPU 竞争，扭曲饱和测试结果。
- **超过 `2,000 RPS` 后，两个 Symfony PHP 服务器依然高于 `axum-laravel-rust`**：即使去掉 Caddy，`swoole-symfony` 达到 `3,430.0 RPS`（`axum-laravel-rust` 的 `1.30x`），`rapira-symfony` 达到 `2,912.5 RPS`（`axum-laravel-rust` 的 `1.10x`）。在 `2,638 RPS` 零丢弃窗口中，`rapira-symfony` 的 p99 为 `2.20 ms`，而 `axum-laravel-rust` 为 `12.10 ms`。`axum-laravel-rust` 仍沿用与 Laravel PHP 相同的列表三次查询与模型水合模式，而两个 Symfony 配置采用两次查询加标量联表。
- **`rapira-symfony` 对比 `swoole-symfony`**：`swoole-symfony` 的饱和吞吐量高出 18%（`3,430.0` 对比 `2,912.5 RPS`），稳态内存更低（`57.54` 对比 `66.75 MiB`）。两者均使用 1 个 HTTP I/O 线程（`SWOOLE_REACTORS=1` 对比 `--cpus=1` 下 Rapira 的单个 `rapira-io-0` 分片），因此上限差异主要来自 PHP NTS 与 ZTS 的开销差距。在 `ramp2k` 中，`rapira-symfony` 取得了六个对象中最低的 p95（`1.221 ms`）和 p99（`1.714 ms`）延迟。在 `ramp5k` 过载期间，`rapira-symfony` 保持了 `0.00%` HTTP 失败率和最佳窗口 `494 ms` p99，而 `swoole-symfony` 出现了 189 次失败和最佳窗口 `2,009 ms` p99。`rapira-symfony` 的峰值内存还低了 36%（`93.85` 对比 `145.82 MiB`），镜像大小为 `192 MB`，低于 `622 MB`。
- **`axum-laravel-rust` 领先的方面**：`axum-laravel-rust` 拥有最小的容器镜像（`118 MB`），以及最低的稳态内存（`19.13 MiB`）和 `ramp2k` 内存（`18.66 MiB`）。在正常负载下它无需 PHP worker 池或 OPcache 内存预算即可保持低延迟。
- **测试局限**：我们使用了 3 分钟爬坡而非原始的 20 分钟爬坡。该宿主机上的 rootless Podman 未开放 cgroup v2 `cpuset`，因此容器使用了与上游 `compose.yaml` 一致的 `--cpus=1` CFS 配额。单台本地主机访问 MySQL 的网络延迟也远低于云端托管数据库。

## 总结建议

1. **在更换语言重写前先分析框架**：在这个单 vCPU API 中，PHP 本身并不是瓶颈。在 PHP 内部从 `rapira-laravel` 配置切换到 `rapira-symfony` 配置就带来了 `15.2x` 的吞吐提升。在相同的 Eloquent 代码上更换应用服务器主要改善了内存占用与失败率，而不是极限 RPS。
2. **根据接口特征控制查询次数与水合方式**：读多写少的列表接口在每次请求中构造完整 ORM 实体图的代价很高。显式字段投影与关联查询可以同时减少数据库开销和对象分配。
3. **从完整的运行特征评估运行时**：单一上限下的吞吐量只是其中一个指标。负载下的尾延迟、过载时的错误表现、峰值内存和镜像大小在生产环境中同样重要。

查看 [Laravel](/zh/docs/frameworks/laravel) 和 [Symfony](/zh/docs/frameworks/symfony) 指南，在 Rapira 上运行你的应用。
