---
title: Versiones
description: "Novedades de cada versión, cambios incompatibles, guías de actualización y ejemplos para los releases de Rapira."
---

Esta página enumera los cambios importantes, los pasos de migración y ejemplos funcionales para cada versión de Rapira. Consulta la página de [GitHub Releases](https://github.com/rapira-rs/rapira/releases) para ver todos los binarios y sumas de verificación, o abre la página [Descargar](/es/download/).

## v0.10.0 {#v0-10-0}

Rapira v0.10.0 pasa a un runtime de proceso único con hilos worker ZTS y añade gRPC server-streaming y URLs remotas para el descriptor set. También introduce `rapira pack` con un VFS `/app` en memoria, middleware HTTP de compresión integrado, PHP 8.6, binarios estáticos para Linux e imágenes de contenedor Distroless.

### Cambios incompatibles y cómo actualizar {#v0-10-0-breaking-changes icon="warning" badge="breaking"}

Revisa cada cambio incompatible antes de actualizar desde v0.9.

#### 1. Actualiza las claves de servidor y de pool en `rapira.toml` {icon="warning"}

Rapira rechaza las claves desconocidas en el arranque. Aplica estos cambios de nombre y eliminaciones en `rapira.toml`:

- Renombra `[supervisor]` a `[server]`.
- Renombra `process_control_timeout_secs` a `stop_timeout_secs`.
- Renombra `[http.pool].processes` y `[grpc.pool].processes` a `workers`.
- Elimina `[http.pool].max_memory_mb`, `[grpc.pool].max_memory_mb` y `[http].io_threads`.
- Comprueba las rutas de escucha `unix:` relativas en `[http]`, `[grpc]` y `[observability]`. Ahora se resuelven respecto al directorio de `rapira.toml` en lugar del directorio de trabajo actual.

Antes (v0.9):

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

Después (v0.10):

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

Consulta [Configuración](/es/docs/configuration/) para ver todas las claves admitidas.

#### 2. Cambia tus compilaciones propias de PHP embed a ZTS y comprueba las versiones de OPcache {icon="warning"}

Rapira ahora ejecuta los workers PHP como hilos dentro de un único proceso del servidor. Los binarios de release, los paquetes y las imágenes de contenedor ya incluyen PHP thread-safe (ZTS).

- Si compilas PHP desde el código fuente, configúralo con `--enable-zts --disable-zend-signals --enable-embed=shared`. Consulta [Compilar desde el código](/es/docs/intro/build-from-source/).
- Una compilación de `libphp` NTS sigue funcionando, pero solo permite un pool y limita `workers` a `1`.

> [!WARNING]
> **Requisito de OPcache para múltiples workers**
>
> Ejecutar más de un worker entre todos los pools con OPcache activado requiere PHP **8.4.29**, **8.5.14**, **8.6.1** o posterior. En versiones de parche anteriores, define el total de workers en `1` o define `opcache.enable = 0`.

Consulta [Modelo de procesos](/es/docs/process-model/) para ver cómo los hilos comparten el proceso del servidor.

#### 3. Actualiza los Dockerfiles para las imágenes ZTS completas y la eliminación de `redis` {icon="warning"}

`ghcr.io/rapira-rs/rapira:php8.x` es ahora una imagen completa de Debian Trixie con PHP ZTS en lugar de una carga útil `scratch` para `COPY --from`. Rapira también ha eliminado la extensión de PHP `redis` porque no es segura bajo PHP ZTS.

Sustituye las capas de imagen con `COPY --from` por `FROM ghcr.io/rapira-rs/rapira:php8.6` o `FROM ghcr.io/rapira-rs/rapira:php8.6-distroless`:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6
WORKDIR /app
COPY . /app
CMD ["rapira", "serve", "/app/rapira.toml"]
```

> [!WARNING]
> Si tu aplicación usaba la extensión `redis`, cambia a un cliente PHP puro como Predis o compila una capa de extensión compatible con ZTS. Consulta [Docker](/es/docs/intro/installation/#docker) y [Distroless](/es/docs/intro/installation/#distroless).

#### 4. Elimina las métricas de Prometheus suprimidas {icon="warning"}

Como ahora los workers se ejecutan como hilos en un único proceso, Rapira ha eliminado estas familias de métricas por proceso de `/metrics`:

- `rapira_worker_exits_total`
- `rapira_worker_rss_bytes`
- `rapira_worker_pss_bytes`

Elimina estas series de los paneles de Prometheus y de las reglas de alerta. Monitoriza la memoria del proceso mediante métricas del contenedor o del host. Consulta [Métricas y comprobaciones de estado](/es/docs/observability/).

#### 5. No conserves `$call->getResponseMetadata()` después de finalizar la llamada {icon="warning"}

En el plugin gRPC, `$call->getResponseMetadata()` ahora devuelve el propio objeto de llamada (`UnaryCall` o `ServerStreamingCall`). No guardes ese valor de retorno en una propiedad ni en una variable estática entre iteraciones.

```php
$call->getResponseMetadata()->addHeader('x-server', 'rapira');
$call->respond($payload);
```

Consulta [Metadatos](/es/docs/grpc/#metadata).

#### 6. Valida las cabeceras `Content-Length` en modo HTTP Dispatcher {icon="warning"}

`Exchange::writeHead()` ahora lanza `\ValueError` si `content-length` se repite o no es un entero no negativo. Elimina las entradas `Content-Length` duplicadas antes de llamar a `writeHead()`. Consulta [Modo Dispatcher](/es/docs/dispatcher/).

---

### gRPC server-streaming y descriptor sets remotos {#v0-10-0-grpc icon="stream" badge="major"}

Rapira ahora atiende RPCs server-streaming sobre gRPC, gRPC-Web binario y Connect streaming. `GrpcDispatcher::receive()` devuelve una `UnaryCall` o una `ServerStreamingCall`.

Define un método server-streaming en `proto/echo.proto` y genera el descriptor set:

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

Gestiona tanto llamadas unarias como server-streaming en `grpc.php` pasando un `\Generator` a `ServerStreamingCall::respond()`:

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

Puedes cargar `[grpc].descriptor_set` desde una URL `http://` o `https://` en el arranque. El interceptor `auth` verifica tokens bearer con comparación SHA-256 en tiempo constante:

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

Prueba el endpoint en streaming con `grpcurl`:

```sh
grpcurl -plaintext -H 'authorization: Bearer ci.deploy-token' -d '{"text":"hello"}' 127.0.0.1:50051 example.v1.Echo/Watch
```

Consulta [Llamadas server-streaming](/es/docs/grpc/#server-streaming), [Cargar el descriptor set desde una URL](/es/docs/grpc/#descriptor-set-url) y [Autenticación](/es/docs/grpc/#authentication).

### Empaquetar aplicaciones con `rapira pack` y el VFS `/app` {#v0-10-0-pack icon="package" badge="major"}

`rapira pack` incrusta tu aplicación PHP, `rapira.toml` y un `php.ini` opcional en un binario `rapira` ELF de 64 bits para Linux o Mach-O para macOS.

Empaqueta un directorio de aplicación y ejecuta el ejecutable resultante directamente desde memoria:

```bash
rapira pack . -o dist/my-app --php-ini php.ini
./dist/my-app
```

Usa un [binario estático para Linux](/es/docs/intro/installation/#static-linux) con `--base` para crear un único ejecutable autocontenido con PHP y tu aplicación incrustados:

```bash
rapira pack . -o dist/my-app --base ./rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira
./dist/my-app
```

> [!NOTE]
> **El VFS `/app` en memoria requiere PHP 8.5 o posterior**
>
> En PHP 8.5 y PHP 8.6, el ejecutable empaquetado monta tus archivos en solo lectura en memoria en `/app` sin extracción a disco. Admite streams PHP, `stat`, `glob`, `SplFileInfo`, `SplFileObject`, `opcache.preload`, `open_basedir`, archivos estáticos y `Exchange::sendFile()`.

En PHP 8.4, o cuando una aplicación necesita archivos en disco, extrae el paquete una vez con `--extract-dir` o `RAPIRA_EXTRACT_DIR`:

```bash
./dist/my-app --extract-dir /var/cache/my-app
```

Consulta [Empaquetar una aplicación](/es/docs/packing/), [VFS `/app` en memoria](/es/docs/packing/#vfs) y [Extraer a disco](/es/docs/packing/#extract-dir).

### Runtime ZTS de proceso único y controles del pool {#v0-10-0-runtime icon="layers" badge="major"}

v0.10 añade variables de entorno por pool, relojes de ejecución de CPU, espera progresiva ante fallos de arranque, inspección de objetos vivos y recargas coordinadas de OPcache.

Configura variables de entorno del pool, medición de tiempo de CPU y límites de arranque en `rapira.toml`:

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

Inspecciona objetos PHP vivos en los modos Worker o Dispatcher sin añadir referencias fuertes:

```php
$counts = \Rapira\count_objects();
\Rapira\log('live objects', \Rapira\LogLevel::Info, [
    'orders' => $counts[App\Order::class] ?? 0,
]);

$instances = \Rapira\get_objects([App\Order::class]);
foreach ($instances as $order => $_) {
    // Inspecciona cada objeto retenido de forma débil.
}
```

Cambia una versión desplegada mediante enlace simbólico y recarga todos los pools con reinicios coordinados de OPcache:

```bash
ln -sfn /srv/releases/2026-12-03 /srv/current
kill -HUP "$(cat /run/rapira.pid)"
```

Consulta [Modelo de procesos](/es/docs/process-model/), [La tabla `[http.pool]`](/es/docs/configuration/#http-pool), [La tabla `[http.pool.env]`](/es/docs/configuration/#http-pool-env), [Inspeccionar objetos vivos](/es/docs/worker/#object-inspection) y [Códigos de salida](/es/docs/cli/#exit-codes).

### Middleware de compresión HTTP y rendimiento de E/S {#v0-10-0-http icon="bolt"}

Las conexiones HTTP ahora se ejecutan en shards de E/S `LocalSet` dedicados de un solo hilo con análisis multiparte en streaming y fragmentos de cuerpo sin procesar sin copia.

Activa la compresión integrada de respuestas `zstd` y `gzip` con `"compress"` en `http.middleware`:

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
> Pon `"compress"` antes de `"static"` en `http.middleware` para comprimir tanto archivos estáticos como respuestas de PHP.

Verifica la compresión con `curl`:

```bash
curl -i -H 'Accept-Encoding: zstd, gzip' http://127.0.0.1:8000/app.js
```

`static_files` comparte su caché de archivos en todo el proceso del servidor y detecta renombrados atómicos por inodo e ID de dispositivo. También confina los enlaces simbólicos dentro de la raíz estática configurada tanto en disco como en el VFS `/app`.

Consulta [La tabla `[http.compress]`](/es/docs/configuration/#http-compress), [Peticiones y respuestas HTTP](/es/docs/http/) y [Archivos estáticos](/es/docs/static-files/).

### Binarios estáticos para Linux, imágenes Distroless y PHP 8.6 {#v0-10-0-distribution icon="download"}

v0.10 añade compilaciones de PHP 8.6 y tarballs estáticos de un solo binario para Linux (`-static.tar.gz` para PHP 8.5 y 8.6). También distribuye imágenes de contenedor Distroless sin privilegios root sobre `gcr.io/distroless/cc-debian13:nonroot`. Las imágenes de contenedor se vuelven a compilar automáticamente cuando cambian las imágenes base de PHP o Distroless.

Descarga y verifica un binario estático para Linux:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-SHA256SUMS.txt
sha256sum -c --ignore-missing rapira-v0.10.0-SHA256SUMS.txt
tar xzf rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
./rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira --version
```

Ejecuta una aplicación en un contenedor Distroless de solo lectura:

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

Consulta [Binarios estáticos para Linux](/es/docs/intro/installation/#static-linux), [Distroless](/es/docs/intro/installation/#distroless) y [Descargar](/es/download/).

## Versiones anteriores {#earlier-releases}

- **[v0.9.2](https://github.com/rapira-rs/rapira/releases/tag/v0.9.2)** (2026-11-01): Reciclaje de la aplicación al alcanzar `max_requests` y al recargar, `HttpDispatcherInfo::serverName()` y `serverPort()`, correcciones de drenaje HTTP/gRPC y la extensión Sodium. Lee el [artículo sobre Rapira 0.9.2](/es/blog/rapira-0-9-2/).
- **[v0.9.1](https://github.com/rapira-rs/rapira/releases/tag/v0.9.1)** (2026-10-07): Corrección de fallos en `isCancelled()` e `isFinalized()` en compilaciones de release para x86-64 y manejo de cabeceras `Transfer-Encoding` y `Connection` en HTTP/1.1.
- **[v0.9.0](https://github.com/rapira-rs/rapira/releases/tag/v0.9.0)** (2026-10-05): Pools de workers HTTP y gRPC independientes, plugin unario gRPC/gRPC-Web/Connect con autenticación por token bearer, `/metrics` de Prometheus, sondas `/livez` y `/readyz` y extensiones de PHP incluidas.
- **[v0.8.1](https://github.com/rapira-rs/rapira/releases/tag/v0.8.1)** (2026-09-05): Distribución mejorada de conexiones HTTP entre workers en Linux.
- **[v0.8.0](https://github.com/rapira-rs/rapira/releases/tag/v0.8.0)** (2026-09-02): Servidor HTTP/1.1 con Hyper y Tower, API en tiempo de ejecución `\Rapira\Mode` y servicio de archivos estáticos con caché en memoria.
