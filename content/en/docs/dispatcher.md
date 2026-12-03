---
title: Dispatcher mode
description: "The Rapira HTTP dispatcher loop, the Request and Exchange API, uploads, sendFile(), and dispatcher exceptions."
---

Dispatcher mode keeps the PHP application initialized between requests like [Worker mode](/docs/worker), but delivers each request as an object through `\Rapira\get_dispatcher()->receive()` instead of refilling superglobals. This guide covers the HTTP dispatcher; see [gRPC](/docs/grpc) for the gRPC call API and [Execution modes](/docs/execution-modes) to compare all modes.

## The receive loop

Initialize the application, get the dispatcher, and loop until Rapira closes it:

```php
<?php
// worker.php
use Rapira\Exception\ClosedException;
use Rapira\Exception\WorkDiscardedException;
use Rapira\LogLevel;

require __DIR__ . '/vendor/autoload.php';

$app = new App(); // The worker creates this object once and reuses it.
$dispatcher = \Rapira\get_dispatcher();

while (true) {
    try {
        $exchange = $dispatcher->receive();
    } catch (ClosedException) {
        break; // No more requests arrive for this worker.
    }

    try {
        $body = $app->handle($exchange->getRequest());
        $exchange->writeHead(200, ['content-type' => ['text/plain']]);
        $exchange->writeBody($body); // $eos is true by default, so this call ends the response.
    } catch (WorkDiscardedException) {
        // The client left before the response ended.
    } catch (\Throwable $e) {
        \Rapira\log('request failed', LogLevel::Error, ['exception' => $e]);
    }

    unset($exchange); // If the response did not end, Rapira sends 500 or cuts the response.
}
```

Dispatcher is the default mode. Set it explicitly in `[http.pool]` of `rapira.toml`:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "app/worker.php"
mode = "dispatcher"
```

```sh
rapira serve rapira.toml
```

See [Configuration](/docs/configuration#http-pool) for all pool keys.

## Receive a request

`\Rapira\get_dispatcher()` returns a `Rapira\Http\HttpDispatcher` in an HTTP pool. It throws `Rapira\Exception\NoDispatcherError` in Classic and Worker modes. Use `\Rapira\get_mode()` in scripts that support multiple modes.

| Method | Behavior |
| --- | --- |
| `receive(int $timeout = -1): Exchange` | Waits for the next request. Timeout is in microseconds (`-1` waits indefinitely, `0` returns immediately). Throws `Rapira\Exception\TimeoutException` on timeout. |
| `tryReceive(): ?Exchange` | Returns the next request or `null` without waiting. |
| `getInfo(): HttpDispatcherInfo` | Returns `pendingCount()` (queued requests for this worker) and `activeCount()` (`0` or `1`). |
| `name(): string` | Returns `"http"`. |

`receive()` blocks the PHP thread with zero CPU while waiting and skips queued requests whose clients already disconnected. PHP `max_execution_time` pauses while waiting in `receive()` or waiting for response stream space, and resets for each request. See [Pool management](/docs/process-model#pool-management) for `execution_clock` and multi-worker timer behavior.

## One exchange at a time

Each worker handles one exchange at a time. Finalize the current exchange before calling `receive()` or `tryReceive()` again, or the call throws `\Error`. Fibers do not change this rule; increase `http.pool.workers` for higher concurrency.

These calls finalize an exchange:

- `writeBody()` or `sendFile()` with `$eos = true` (the default).
- `writeTrailers()`.

If Rapira detects cancellation of an open exchange, `receive()` and `tryReceive()` discard it instead of throwing `\Error`. Dropping the last reference to an open exchange (for example with `unset($exchange)`) ends the response. If PHP has not sent the head, Rapira sends `500` with an empty body. If PHP already sent the head, Rapira cuts the response.

Sending all declared `Content-Length` bytes with `$eos = false` does not finalize the exchange; finalize it before the next receive call. A connection close after complete response delivery does not cancel the exchange, while an early disconnect can cancel it.

`http.pool.request_terminate_timeout_secs` starts counting when `receive()` or `tryReceive()` returns, and the watchdog wakes blocked response writes at the limit. See [Pool management](/docs/process-model#pool-management).

## How the loop ends

During shutdown, Rapira closes the dispatcher. After Rapira closes the dispatcher and its queue drains, `receive()` and `tryReceive()` throw `Rapira\Exception\ClosedException`. After `http.pool.max_requests` or a reload, the dispatcher closes immediately for the current app instance. Queued requests wait for the next app instance on the same thread. Catch `ClosedException` and exit the loop so the entry script ends.

An uncaught exception or fatal error restarts the entry script on the same worker thread. The client of any open exchange receives an error or incomplete response.

<section class="faq-section">
<details class="faq-item">
<summary>What happens when the entry script exits before <code>ClosedException</code>?</summary>
<div class="faq-answer">

If the script already handled at least one request, Rapira restarts it on the same worker thread. If it exited before handling any request, Rapira counts a failed boot and retries with backoff. Before the pool has served a request, reaching `http.pool.max_boot_failures` exits with code `70`. See [Pool management](/docs/process-model#pool-management).

</div>
</details>
</section>

## The request

`$exchange->getRequest()` returns a read-only `Rapira\Http\Request` (the same object on repeated calls):

| Property | Type | Value |
| --- | --- | --- |
| `method` | `string` | Request method, such as `GET`. |
| `uri` | `string` | Absolute URI, such as `http://example.com/a?b=1`. Scheme is always `http`; missing authority defaults to the server address. |
| `target` | `string` | Raw request target, such as `/a?b=1` for origin-form requests. |
| `authority` | `?string` | `Host` header value, or the URI authority on an HTTP/1.0 absolute-form request without `Host`; `null` when neither is present. |
| `protocol` | `string` | `HTTP/1.1` or `HTTP/1.0`. |
| `headers` | `array<string, list<string>>` | Request headers with lowercase names and lists of values. |
| `body` | `string` or `Multipart` | Raw body string, or a `Rapira\Http\Multipart` for `multipart/form-data`. |
| `remote` | `InetAddress` or `UnixAddress` | Client address (`ip`/`port` or `path`). |
| `server` | `InetAddress` or `UnixAddress` | Listener address. |
| `tls` | `?Rapira\Tls` | Always `null` (Rapira has no TLS listener). |
| `receivedAt` | `float` | Unix timestamp in seconds when Rapira received the request. |

Rapira reads raw bodies and multipart fields into memory before PHP receives the request, and spools multipart files to disk. `http.max_body_size_mb` limits total body size. See [HTTP](/docs/http).

`$_SERVER` keeps its startup values across requests in Dispatcher mode. See [`$_SERVER` before the first request](/docs/execution-modes#server-before-the-first-request).

## The response

`Rapira\Http\Exchange` uses `array<string, list<string>>` for `$headers` and `$trailers`:

| Method | Behavior |
| --- | --- |
| `writeHead(int $status, array $headers = []): void` | Sets status (`100` to `599`) and headers. Rapira does not forward `1xx` heads, and `101` sends `502` to the client. Sent with the first body write, `flush()`, or `writeTrailers()`. |
| `writeBody(string $content, bool $eos = true): void` | Writes body bytes. Defaults to status `200` if called without `writeHead()`. Pass `$eos = false` to stream more chunks. |
| `sendFile(string $path, int $offset = 0, ?int $length = null, bool $eos = true): void` | Streams a file or byte range as body data. See [Send a file](#send-a-file). |
| `writeTrailers(array $trailers): void` | Finalizes the response after `writeHead()` or a body write. Rapira does not transmit HTTP trailers to the client. |
| `flush(): void` | Sends the response head immediately (status `200` if no `writeHead()` ran). |
| `isFinalized(): bool` | Returns `true` when PHP finalizes the exchange or Rapira detects cancellation. |
| `isCancelled(): bool` | Returns `true` when Rapira detects cancellation before complete delivery. |

Set `content-length` in `writeHead()` when you know the total size. Writing past it sends only the remaining bytes, ends the response, and throws `ContentLengthExceededError`. Without `content-length`, Rapira frames the body automatically. See [Response transmission](/docs/http#response-transmission).

To stream a response, call `writeBody()` with `$eos = false` for each chunk. Then call `writeBody('')` to end the response.

If a slow client fills the response channel, writes block the PHP thread until space opens or the channel closes. This also blocks Fibers in that worker.

## Uploads

Rapira parses `multipart/form-data` bodies before PHP receives the request and sets `Request::$body` to `Rapira\Http\Multipart`:

| Class | Properties |
| --- | --- |
| `Multipart` | `fields` (list of `FormField`), `files` (list of `UploadedFile`). |
| `FormField` | `name`, `value`, `headers`. |
| `UploadedFile` | `name`, `clientFilename`, `clientMediaType`, `headers`, `tmpPath`, `size`. |

Inside a quoted `name` or `filename` parameter of `content-disposition`, Rapira unescapes `\\` to `\` and `\"` to `"`. This matches PHP in Classic and Worker modes and leaves other backslashes unchanged. A trailing `\` inside a quoted value escapes the closing quote, causing `400` or merging subsequent parameters into the value.

Rapira writes each uploaded file into a numbered subdirectory of `rapira-spool-<pid>` under `http.uploads.dir` and exposes its path in `UploadedFile::$tmpPath`. Rapira deletes temporary files when the response ends. Move a file with `rename()` before finalizing the response to keep it.

Rapira returns `400` for malformed multipart bodies and `413` when a request exceeds [`[http.uploads]`](/docs/configuration#the-http-uploads-table) limits without invoking PHP.

## Send a file {#send-a-file}

`sendFile()` reads only files inside the sendfile root (default: the `http.pool.entrypoint` directory). Relative paths start in the PHP working directory, and `chdir()` persists across exchanges in the same app instance. Rapira resolves symbolic links before checking containment and resolves the root once per app instance so symlink deploys take effect on reload. See [The `[http.sendfile]` table](/docs/configuration#the-http-sendfile-table).

The host opens the file directly, so PHP `open_basedir` does not restrict `sendFile()`; the sendfile root enforces containment.

Rapira validates the path and opens the file in two separate steps. A writer inside the sendfile root could swap in a symbolic link between steps. Restrict write access on the sendfile root and its subdirectories to trusted users.

In a packed binary running with the in-memory `/app` VFS, `sendFile()` resolves `/app` roots and relative paths against the VFS working directory. It streams bytes directly from memory with no disk open or symlink race. VFS and host roots stay isolated: `/app` roots reject host files and host roots reject `/app` files. See [In-memory `/app` VFS](/docs/packing#vfs).

`sendFile()` throws `Rapira\Http\Exception\FileNotSendableException` without writing data when:

- The path resolves outside the sendfile root.
- The file does not exist or is not a regular file.
- `$offset` or `$length` extends past the end of the file.

Passing `$offset < 0`, `$length < 1`, or a `$path` containing a NUL byte throws `\ValueError`.

Rapira does not set `content-type`, `etag`, or range headers for `sendFile()`. Set them with `writeHead()`:

```php
$exchange->writeHead(200, ['content-type' => ['application/pdf']]);
$exchange->sendFile(__DIR__ . '/files/report.pdf');
```

## Exceptions

All `Rapira\*` exception classes implement `Rapira\Exception\RapiraThrowable`; plain `\Error` and `\ValueError` do not.

| Exception | Thrown by | Cause |
| --- | --- | --- |
| `Rapira\Exception\ClosedException` | `receive()`, `tryReceive()` | Rapira closed the dispatcher; no more requests arrive for this app instance. |
| `Rapira\Exception\TimeoutException` | `receive()` | No request arrived before the timeout. |
| `Rapira\Exception\NoDispatcherError` | `\Rapira\get_dispatcher()` | The pool does not run in Dispatcher mode. |
| `Rapira\Exception\WorkDiscardedException` | Write methods | Rapira cancelled the exchange before PHP finalized it. |
| `Rapira\Exception\AlreadyFinalizedError` | `writeBody()`, `sendFile()`, `writeTrailers()`, `flush()` | The response already ended. |
| `Rapira\Http\Exception\HeadAlreadyWrittenError` | `writeHead()` | PHP already set the head or ended the response. |
| `Rapira\Http\Exception\HeadNotWrittenError` | `writeTrailers()` | Neither head nor body has been written yet. |
| `Rapira\Http\Exception\ContentLengthExceededError` | `writeBody()`, `sendFile()` | The write exceeds the declared `content-length`. |
| `Rapira\Http\Exception\FileNotSendableException` | `sendFile()` | The file is missing, outside the root, not a regular file, or shorter than requested. |
| `\Error` | `receive()`, `tryReceive()` | The previous exchange is still open. |
| `\Error` | `rapira_finish_request()` | Unavailable in Dispatcher mode; finalize the exchange instead. |
| `\ValueError` | Several methods | Invalid argument: status outside `100..599`, duplicate or invalid `content-length`, invalid header or trailer field (such as `content-type` in trailers), or invalid `sendFile()` `$offset`/`$length`/`$path`. |

## Output from `echo`

In Dispatcher mode, `echo`, `print`, and other PHP output go to the `php` log target at `info` level instead of the client. The default `error` log level hides them; see [Per-target overrides](/docs/logging#per-target-overrides).

## IDE stubs

Add [`rapira.stub.php`](https://github.com/rapira-rs/rapira/blob/main/crates/sapi/rapira.stub.php), [`rapira_http.stub.php`](https://github.com/rapira-rs/rapira/blob/main/crates/plugins/http/rapira_http.stub.php), and [`rapira_exception.stub.php`](https://github.com/rapira-rs/rapira/blob/main/crates/sapi/rapira_exception.stub.php) to your project for IDE completion.
