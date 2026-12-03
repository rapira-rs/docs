---
title: 快速开始
description: "以 Classic 和 Worker 模式运行 PHP 应用。将设置存入 rapira.toml。"
---

本指南先以 Classic 模式运行 PHP 脚本，再将其转换为 Worker 模式。开始前请先安装 [Rapira](/zh/docs/intro/installation)。

## Classic 模式

Classic 模式无需修改代码即可运行任何现有 PHP 应用。Rapira 与 php-fpm 一样，为每个请求重新运行入口脚本。

新建 `public/index.php`：

```php
<?php
header('Content-Type: text/plain');
echo "Hello, " . ($_GET['name'] ?? 'anonymous') . "!\n";
echo "Method: {$_SERVER['REQUEST_METHOD']}\n";
```

在 `public/` 目录旁创建 `rapira.toml`。将 `mode` 设为 `"classic"`，并将 `entrypoint` 指向入口脚本：

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "public/index.php"
mode = "classic"
```

启动服务器：

```sh
rapira serve rapira.toml
```

Rapira 监听 `127.0.0.1:8000`。从另一个终端发送请求：

{{< code-group >}}
{{< code-tab label="Linux / macOS" >}}
```bash
curl 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< code-tab label="Windows" >}}
```powershell
curl.exe 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< /code-group >}}

```text
Hello, world!
Method: GET
```

worker 线程在请求之间保持活动，并在每个线程中保留已初始化的 PHP 解释器。Classic 模式在每次请求后清除请求状态，包括变量、自动加载器和框架对象。

## Worker 模式

Worker 模式初始化脚本一次，并在循环中处理请求。Rapira 为每个请求重新填充超全局变量，并保持 `echo` 和 `header()` 正常工作。请参阅[执行模式](/zh/docs/execution-modes)。

在项目根目录新建 `worker.php`：

```php
<?php

// 该值在当前 worker 的每次请求之间保持可用。
$handled = 0;

$handler = static function () use (&$handled): void {
    $handled++;
    header('Content-Type: text/plain');
    echo "Hello, " . ($_GET['name'] ?? 'anonymous') . "!\n";
    echo "this worker handled {$handled} request(s)\n";
};

while (\Rapira\handle_request($handler)) {
    gc_collect_cycles();
}
```

`\Rapira\handle_request()` 等待请求，运行处理函数并返回 `true`。当 worker 停止或重启应用时返回 `false`，从而结束循环。只能从顶层脚本循环调用 `\Rapira\handle_request()`；在其他模式下调用会抛出 `Rapira\Exception\NotInWorkerModeError`。

Rapira 通过内置 PHP 模块提供 `\Rapira\handle_request()`，因此该示例不需要自动加载器。使用 Composer 依赖的应用必须在循环前加载 `vendor/autoload.php`。

使用 `Ctrl-C` 停止 Classic 服务器。将 `rapira.toml` 更新为 Worker 模式：

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "worker.php"
mode = "worker"
```

重新启动 Rapira：

```sh
rapira serve rapira.toml
```

多次发送请求：

{{< code-group >}}
{{< code-tab label="Linux / macOS" >}}
```bash
curl 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< code-tab label="Windows" >}}
```powershell
curl.exe 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< /code-group >}}

每个 worker 线程从线程池队列拉取请求并维护自己的计数器。默认情况下，Rapira 将 worker 数量与可用 CPU 匹配。在 `[http.pool]` 中设置 `workers = 1` 以运行单个 worker。请参阅[进程模型](/zh/docs/process-model)。

在 `while` 循环之前创建的对象会一直保留在内存中直到应用重启，包括 Composer 自动加载器、容器、连接、路由和模板。每次迭代仅重置请求状态。

> [!WARNING]
> 请重置保留在内存中的请求状态，例如静态属性、全局变量和未提交的事务。请参阅 [Worker 模式](/zh/docs/worker)。

调用 `rapira_finish_request()` 可在处理函数完成响应后处理工作前先刷新响应。请参阅[提前结束响应](/zh/docs/http#finishing-the-response-early)。

## 配置文件

`rapira serve` 仅接受配置文件路径。Rapira 在启动时会拒绝未知的键。请参阅[配置](/zh/docs/configuration)和[命令行](/zh/docs/cli)。

> [!NOTE]
> 相对 `http.pool.entrypoint` 路径以 `rapira.toml` 所在目录为基准解析，而非当前工作目录。

## 停止服务器

按 `Ctrl-C` 平稳停止服务器。在 Linux 和 macOS 上，第一个 `SIGINT` 或 `SIGTERM`（在 Windows 上为 `Ctrl-C` 或 `Ctrl-Break`）会关闭监听器、排空打开的连接并停止 PHP。再次按 `Ctrl-C` 会强制以退出码 `130` 立即退出。请参阅[信号](/zh/docs/process-model#signals)。

## 下一步

- [Worker 模式](/zh/docs/worker)：常驻循环契约、状态清理与应用回收。
- [Dispatcher 模式](/zh/docs/dispatcher)：流式响应、文件上传与 `sendFile()`。
- [框架集成](/zh/docs/frameworks/)：Symfony、Laravel 和 Yii3 的集成指南。
