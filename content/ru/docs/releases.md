---
title: Релизы
description: "Ключевые изменения, ломающие изменения, руководства по обновлению и примеры для релизов Rapira."
---

На этой странице перечислены важные изменения, шаги миграции и рабочие примеры для каждого релиза Rapira. Все бинарные файлы и контрольные суммы находятся на [странице релизов GitHub](https://github.com/rapira-rs/rapira/releases), либо откройте страницу [Скачать](/ru/download/).

## v0.10.0 {#v0-10-0}

Rapira v0.10.0 переходит на однопроцессный рантайм с потоками ZTS-воркеров и добавляет серверно-потоковый gRPC и загрузку наборов дескрипторов по удалённому URL. Релиз также включает `rapira pack` с виртуальной файловой системой `/app` в памяти, встроенный middleware сжатия HTTP, поддержку PHP 8.6, статические бинарники для Linux и образы контейнеров Distroless.

### Ломающие изменения и руководство по обновлению {#v0-10-0-breaking-changes icon="warning" badge="breaking"}

Перед обновлением с v0.9 проверьте каждое ломающее изменение ниже.

#### 1. Обновите ключи секций сервера и пула в `rapira.toml` {icon="warning"}

Rapira отклоняет неизвестные ключи при запуске. Примените следующие переименования и удаления в `rapira.toml`:

- Переименуйте `[supervisor]` в `[server]`.
- Переименуйте `process_control_timeout_secs` в `stop_timeout_secs`.
- Переименуйте `[http.pool].processes` и `[grpc.pool].processes` в `workers`.
- Удалите `[http.pool].max_memory_mb`, `[grpc.pool].max_memory_mb` и `[http].io_threads`.
- Проверьте относительные пути слушателей `unix:` в `[http]`, `[grpc]` и `[observability]`. Теперь они разрешаются относительно каталога файла `rapira.toml`, а не текущего рабочего каталога.

До (v0.9):

```toml
[supervisor]
pidfile = "/run/rapira.pid"
process_control_timeout_secs = 30

[http]
listen = "127.0.0.1:8000"
io_threads = 2

[http.pool]
entrypoint = "public/index.php"
mode = "worker"
processes = 4
max_memory_mb = 256
```

После (v0.10):

```toml
[server]
pidfile = "/run/rapira.pid"
stop_timeout_secs = 30

[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "public/index.php"
mode = "worker"
workers = 4
```

Список всех поддерживаемых ключей приведён на странице [Конфигурация](/ru/docs/configuration/).

#### 2. Переведите собственные сборки PHP на ZTS и проверьте версии OPcache {icon="warning"}

Теперь Rapira запускает PHP-воркеры как потоки внутри одного серверного процесса. Релизные бинарники, пакеты и образы контейнеров уже включают потокобезопасный (ZTS) PHP.

- Если вы собираете PHP из исходников, сконфигурируйте его с флагами `--enable-zts --disable-zend-signals --enable-embed=shared`. См. [Сборка из исходников](/ru/docs/intro/build-from-source/).
- Сборка `libphp` с NTS по-прежнему запускается, но разрешает только один пул и ограничивает `workers` значением `1`.

> [!WARNING]
> **Требование к версии PHP для OPcache с несколькими воркерами**
>
> Работа более одного воркера суммарно во всех пулах при включённом OPcache требует PHP **8.4.29**, **8.5.14**, **8.6.1** или новее. На более старых патч-релизах задайте общее число воркеров равным `1` или установите `opcache.enable = 0`.

Подробнее о том, как потоки совместно используют серверный процесс, см. на странице [Модель процессов](/ru/docs/process-model/).

#### 3. Обновите Dockerfile для полных образов ZTS и удаления `redis` {icon="warning"}

`ghcr.io/rapira-rs/rapira:php8.x` теперь является полным образом Debian Trixie с ZTS PHP вместо заготовки `scratch` для `COPY --from`. В Rapira также удалено расширение PHP `redis`, потому что оно небезопасно при работе с ZTS PHP.

Замените слои с `COPY --from` на `FROM ghcr.io/rapira-rs/rapira:php8.6` или `FROM ghcr.io/rapira-rs/rapira:php8.6-distroless`:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6
WORKDIR /app
COPY . /app
CMD ["rapira", "serve", "/app/rapira.toml"]
```

> [!WARNING]
> Если ваше приложение использовало расширение `redis`, перейдите на клиент на чистом PHP, например Predis, или соберите слой с расширением, совместимым с ZTS. См. [Docker](/ru/docs/intro/installation/#docker) и [Distroless](/ru/docs/intro/installation/#distroless).

#### 4. Удалите убранные метрики Prometheus {icon="warning"}

Поскольку воркеры теперь работают как потоки в одном процессе, Rapira удалила следующие семейства попроцессных метрик из `/metrics`:

- `rapira_worker_exits_total`
- `rapira_worker_rss_bytes`
- `rapira_worker_pss_bytes`

Удалите эти ряды из дашбордов Prometheus и правил оповещений. Отслеживайте память процесса через метрики контейнера или хоста. См. [Метрики и проверки состояния](/ru/docs/observability/).

#### 5. Не сохраняйте `$call->getResponseMetadata()` после завершения вызова {icon="warning"}

В плагине gRPC метод `$call->getResponseMetadata()` теперь возвращает сам объект вызова (`UnaryCall` или `ServerStreamingCall`). Не сохраняйте это возвращаемое значение в свойстве или статической переменной между итерациями.

```php
$call->getResponseMetadata()->addHeader('x-server', 'rapira');
$call->respond($payload);
```

См. [Метаданные](/ru/docs/grpc/#metadata).

#### 6. Проверяйте заголовки `Content-Length` в режиме HTTP Dispatcher {icon="warning"}

Метод `Exchange::writeHead()` теперь выбрасывает `\ValueError`, если заголовок `content-length` повторяется или не является неотрицательным целым числом. Удалите дублирующиеся записи `Content-Length` до вызова `writeHead()`. См. [Режим Dispatcher](/ru/docs/dispatcher/).

---

### Серверно-потоковый gRPC и удалённые наборы дескрипторов {#v0-10-0-grpc icon="stream" badge="major"}

Теперь Rapira обслуживает серверно-потоковые вызовы RPC по протоколам gRPC, бинарному gRPC-Web и потоковому Connect. `GrpcDispatcher::receive()` возвращает `UnaryCall` или `ServerStreamingCall`.

Определите серверно-потоковый метод в `proto/echo.proto` и соберите набор дескрипторов:

```protobuf
syntax = "proto3";

package example.v1;

service Echo {
  rpc Echo(EchoMessage) returns (EchoMessage);
  rpc Watch(EchoMessage) returns (stream EchoMessage);
}

message EchoMessage {
  string text = 1;
}
```

```sh
buf build proto --as-file-descriptor-set -o api.binpb
```

В диспетчере PHP обрабатывайте как унарные, так и серверно-потоковые вызовы, передавая `\Generator` в `ServerStreamingCall::respond()`:

```php
<?php

use Rapira\Exception\ClosedException;
use Rapira\Exception\WorkDiscardedException;
use Rapira\Grpc\ServerStreamingCall;
use Rapira\Grpc\UnaryCall;

$dispatcher = Rapira\get_dispatcher();

try {
    while (true) {
        $call = $dispatcher->receive();

        try {
            if ($call instanceof ServerStreamingCall) {
                $call->getResponseMetadata()->addHeader('x-stream', '1');
                $call->respond((static function (string $request): \Generator {
                    for ($i = 0; $i < 3; $i++) {
                        yield $request;
                    }
                })($call->getMessage()));
            } elseif ($call instanceof UnaryCall) {
                $call->respond($call->getMessage());
            }
        } catch (WorkDiscardedException) {
            continue;
        }
    }
} catch (ClosedException) {
    return;
}
```

Вы можете загружать `[grpc].descriptor_set` по URL `http://` или `https://` при запуске. Интерцептор `auth` проверяет Bearer-токены со сравнением SHA-256 за постоянное время:

```toml
[grpc]
listen = "127.0.0.1:50051"
descriptor_set = "https://schemas.example.com/echo/v1/api.binpb"
reflection = true
interceptors = ["auth"]

[grpc.auth]
tokens_file = "grpc-tokens"

[grpc.pool]
entrypoint = "grpc.php"
mode = "dispatcher"
workers = 2
```

Проверьте потоковый эндпоинт с помощью `grpcurl`:

```sh
grpcurl -plaintext -H 'authorization: Bearer ci.deploy-token' -d '{"text":"hello"}' 127.0.0.1:50051 example.v1.Echo/Watch
```

См. [Серверно-потоковые вызовы](/ru/docs/grpc/#server-streaming), [Загрузка набора дескрипторов по URL](/ru/docs/grpc/#descriptor-set-url) и [Аутентификация](/ru/docs/grpc/#authentication).

### Упаковка приложений с `rapira pack` и VFS `/app` {#v0-10-0-pack icon="package" badge="major"}

`rapira pack` встраивает ваше PHP-приложение, `rapira.toml` и необязательный `php.ini` в 64-битный исполняемый файл `rapira` формата Linux ELF или macOS Mach-O.

Упакуйте каталог приложения и запустите полученный исполняемый файл напрямую из памяти:

```bash
rapira pack . -o dist/my-app --php-ini php.ini
./dist/my-app
```

Используйте [статический бинарник для Linux](/ru/docs/intro/installation/#static-linux) с `--base`, чтобы создать один самодостаточный исполняемый файл со встроенным PHP и вашим приложением:

```bash
rapira pack . -o dist/my-app --base ./rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira
./dist/my-app
```

> [!NOTE]
> **VFS `/app` в памяти требует PHP 8.5 или новее**
>
> На PHP 8.5 и PHP 8.6 упакованный исполняемый файл монтирует файлы только для чтения в памяти по пути `/app` без распаковки на диск. Поддерживаются потоки PHP, `stat`, `glob`, `SplFileInfo`, `SplFileObject`, `opcache.preload`, `open_basedir`, статические файлы и `Exchange::sendFile()`.

На PHP 8.4 или когда приложению нужны файлы на диске, распакуйте бандл один раз с помощью `--extract-dir` или `RAPIRA_EXTRACT_DIR`:

```bash
./dist/my-app --extract-dir /var/cache/my-app
```

См. [Упаковка приложения](/ru/docs/packing/), [Виртуальная файловая система `/app` в памяти](/ru/docs/packing/#vfs) и [Распаковка на диск](/ru/docs/packing/#extract-dir).

### Однопроцессный рантайм ZTS и управление пулами {#v0-10-0-runtime icon="layers" badge="major"}

В v0.10 добавлены переменные окружения для каждого пула, измерение процессорного времени выполнения, задержка повтора при сбоях запуска, инспекция живых объектов и скоординированный сброс OPcache при перезагрузке.

Настройте переменные окружения пула, учёт процессорного времени и пределы сбоев запуска в `rapira.toml`:

```toml
[server]
pidfile = "/run/rapira.pid"
stop_timeout_secs = 30

[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "public/index.php"
mode = "worker"
workers = 4
execution_clock = "cpu"
max_boot_failures = 5
request_terminate_timeout_secs = 30

[http.pool.env]
APP_ENV = "prod"
APP_DEBUG = "0"
```

Инспектируйте живые объекты PHP в режимах Worker и Dispatcher без добавления сильных ссылок:

```php
$counts = \Rapira\count_objects();
\Rapira\log('live objects', \Rapira\LogLevel::Info, [
    'orders' => $counts[App\Order::class] ?? 0,
]);

$instances = \Rapira\get_objects([App\Order::class]);
foreach ($instances as $order => $_) {
    // Проверяйте каждый удерживаемый объект через слабые ссылки.
}
```

Переключите символическую ссылку релиза при деплое и перезагрузите каждый пул со скоординированным сбросом OPcache:

```bash
ln -sfn /srv/releases/2026-12-03 /srv/current
kill -HUP "$(cat /run/rapira.pid)"
```

См. [Модель процессов](/ru/docs/process-model/), [Таблица `[http.pool]`](/ru/docs/configuration/#http-pool), [Таблица `[http.pool.env]`](/ru/docs/configuration/#http-pool-env), [Инспекция живых объектов](/ru/docs/worker/#object-inspection) и [Коды завершения](/ru/docs/cli/#exit-codes).

### Middleware сжатия HTTP и производительность ввода-вывода {#v0-10-0-http icon="bolt"}

Теперь HTTP-соединения обрабатываются на выделенных однопоточных шардах ввода-вывода `LocalSet` с потоковым разбором multipart и передачей сырых фрагментов тела без лишнего копирования.

Включите встроенное сжатие ответов `zstd` и `gzip` с помощью `"compress"` в `http.middleware`:

```toml
[http]
listen = "127.0.0.1:8000"
middleware = ["compress", "static"]

[http.compress]
min_size = 1024
gzip_level = 4
zstd_level = 3

[http.static]
root = "public"
forbid = [".php"]
```

> [!TIP]
> Укажите `"compress"` перед `"static"` в `http.middleware`, чтобы сжимать и статические файлы, и ответы PHP.

Проверьте сжатие с помощью `curl`:

```bash
curl -i -H 'Accept-Encoding: zstd, gzip' http://127.0.0.1:8000/app.js
```

Middleware `static_files` использует общий кеш файлов в процессе сервера и определяет атомарные переименования по номеру inode и идентификатору устройства. Оно также ограничивает символические ссылки пределами настроенного статического корня как на диске, так и в VFS `/app`.

См. [Таблица `[http.compress]`](/ru/docs/configuration/#http-compress), [Запросы и ответы HTTP](/ru/docs/http/) и [Статические файлы](/ru/docs/static-files/).

### Статические бинарники для Linux, образы Distroless и PHP 8.6 {#v0-10-0-distribution icon="download"}

В v0.10 добавлены сборки с PHP 8.6 и статические однофайловые архивы для Linux (`-static.tar.gz` для PHP 8.5 и 8.6). Также поставляются образы контейнеров Distroless без прав root на базе `gcr.io/distroless/cc-debian13:nonroot`. Образы контейнеров автоматически пересобираются при обновлении базовых образов PHP или Distroless.

Скачайте и проверьте статический бинарник для Linux:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-SHA256SUMS.txt
sha256sum -c --ignore-missing rapira-v0.10.0-SHA256SUMS.txt
tar xzf rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
./rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira --version
```

Запустите приложение в контейнере Distroless с корневой файловой системой только для чтения:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6 AS builder
WORKDIR /src
COPY . /src
RUN rapira pack /src -o /usr/local/bin/my-app

FROM ghcr.io/rapira-rs/rapira:php8.6-distroless
COPY --from=builder /usr/local/bin/my-app /usr/local/bin/my-app
ENTRYPOINT ["/usr/local/bin/my-app"]
CMD []
```

```bash
docker build -t my-app .
docker run --init --read-only --tmpfs /tmp:rw,mode=1777 -p 8000:8000 my-app
```

См. [Статические бинарники для Linux](/ru/docs/intro/installation/#static-linux), [Distroless](/ru/docs/intro/installation/#distroless) и [Скачать](/ru/download/).

## Предыдущие релизы {#earlier-releases}

- **[v0.9.2](https://github.com/rapira-rs/rapira/releases/tag/v0.9.2)** (2026-11-01): перезапуск приложений при достижении `max_requests` и при перезагрузке, `HttpDispatcherInfo::serverName()` и `serverPort()`, исправления корректного завершения HTTP/gRPC и расширение Sodium. Читайте [пост о Rapira 0.9.2](/ru/blog/rapira-0-9-2/).
- **[v0.9.1](https://github.com/rapira-rs/rapira/releases/tag/v0.9.1)** (2026-10-07): исправлены падения `isCancelled()` и `isFinalized()` в релизных сборках x86-64, а также обработка заголовков `Transfer-Encoding` и `Connection` в HTTP/1.1.
- **[v0.9.0](https://github.com/rapira-rs/rapira/releases/tag/v0.9.0)** (2026-10-05): независимые пулы воркеров HTTP и gRPC, унарный плагин gRPC/gRPC-Web/Connect с аутентификацией по Bearer-токенам, `/metrics` Prometheus, пробы `/livez` и `/readyz` и встроенные расширения PHP.
- **[v0.8.1](https://github.com/rapira-rs/rapira/releases/tag/v0.8.1)** (2026-09-05): улучшено распределение HTTP-соединений между воркерами в Linux.
- **[v0.8.0](https://github.com/rapira-rs/rapira/releases/tag/v0.8.0)** (2026-09-02): HTTP/1.1-сервер на Hyper и Tower, API времени выполнения `\Rapira\Mode` и отдача статических файлов с кешем в памяти.
