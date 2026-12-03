---
title: Wydania
description: "Najważniejsze zmiany, zmiany niezgodne wstecz, przewodniki aktualizacji i przykłady dla wydań Rapiry."
---

Ta strona wymienia najważniejsze zmiany, kroki migracji oraz działające przykłady dla każdego wydania Rapiry. Wszystkie pliki binarne i sumy kontrolne znajdziesz na stronie [GitHub Releases](https://github.com/rapira-rs/rapira/releases), albo otwórz stronę [Pobierz](/pl/download/).

## v0.10.0 {#v0-10-0}

Rapira v0.10.0 przechodzi na jednoprocesowe środowisko wykonawcze wątków workerów ZTS oraz dodaje strumieniowanie z serwera w gRPC i zdalne adresy URL dla zestawów deskryptorów. Wprowadza również `rapira pack` z VFS `/app` w pamięci, wbudowane middleware kompresji HTTP, PHP 8.6, statyczne binarki dla Linuksa oraz obrazy kontenerów Distroless.

### Zmiany niezgodne wstecz i aktualizacja {#v0-10-0-breaking-changes icon="warning" badge="breaking"}

Przejrzyj każdą z poniższych zmian niezgodnych wstecz przed aktualizacją z wersji v0.9.

#### 1. Zaktualizuj klucze serwera i puli w `rapira.toml` {icon="warning"}

Rapira odrzuca nieznane klucze podczas uruchamiania. Zastosuj następujące zmiany nazw i usunięcia w `rapira.toml`:

- Zmień nazwę `[supervisor]` na `[server]`.
- Zmień nazwę `process_control_timeout_secs` na `stop_timeout_secs`.
- Zmień nazwę `[http.pool].processes` i `[grpc.pool].processes` na `workers`.
- Usuń `[http.pool].max_memory_mb`, `[grpc.pool].max_memory_mb` oraz `[http].io_threads`.
- Sprawdź względne ścieżki nasłuchu `unix:` w sekcjach `[http]`, `[grpc]` oraz `[observability]`. Rozwiązują się teraz względem katalogu pliku `rapira.toml` zamiast bieżącego katalogu roboczego.

Przed (v0.9):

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

Po (v0.10):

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

Zobacz [Konfiguracja](/pl/docs/configuration/), aby poznać każdy obsługiwany klucz.

#### 2. Przełącz samodzielnie kompilowane biblioteki PHP na ZTS i sprawdź wersje OPcache {icon="warning"}

Rapira uruchamia teraz workery PHP jako wątki wewnątrz jednego procesu serwera. Binarki wydań, pakiety oraz obrazy kontenerów zawierają już PHP bezpieczne wątkowo (ZTS).

- Jeśli budujesz PHP ze źródeł, skonfiguruj je z opcjami `--enable-zts --disable-zend-signals --enable-embed=shared`. Zobacz [Budowanie ze źródeł](/pl/docs/intro/build-from-source/).
- Kompilacja NTS `libphp` nadal działa, ale dopuszcza tylko jedną pulę i ogranicza `workers` do `1`.

> [!WARNING]
> **Wymaganie OPcache dla wielu workerów**
>
> Uruchomienie więcej niż jednego workera łącznie we wszystkich pulach przy włączonym OPcache wymaga PHP **8.4.29**, **8.5.14**, **8.6.1** lub nowszego. W starszych wydaniach poprawkowych ustaw łączną liczbę workerów na `1` albo ustaw `opcache.enable = 0`.

Zobacz [Model procesów](/pl/docs/process-model/), aby dowiedzieć się, jak wątki współdzielą proces serwera.

#### 3. Zaktualizuj pliki Dockerfile dla pełnych obrazów ZTS i usunięcia `redis` {icon="warning"}

`ghcr.io/rapira-rs/rapira:php8.x` jest teraz kompletnym obrazem Debiana Trixie z ZTS PHP zamiast pakietu `scratch` dla `COPY --from`. Rapira usunęła również rozszerzenie PHP `redis`, ponieważ nie jest ono bezpieczne pod ZTS PHP.

Zastąp warstwy obrazu `COPY --from` instrukcją `FROM ghcr.io/rapira-rs/rapira:php8.6` albo `FROM ghcr.io/rapira-rs/rapira:php8.6-distroless`:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6
WORKDIR /app
COPY . /app
CMD ["rapira", "serve", "/app/rapira.toml"]
```

> [!WARNING]
> Jeśli aplikacja korzystała z rozszerzenia `redis`, przełącz się na klienta napisanego w czystym PHP, takiego jak Predis, albo zbuduj warstwę z rozszerzeniem bezpiecznym dla ZTS. Zobacz [Docker](/pl/docs/intro/installation/#docker) oraz [Distroless](/pl/docs/intro/installation/#distroless).

#### 4. Usuń wycofane metryki Prometheus {icon="warning"}

Ponieważ workery działają teraz jako wątki w jednym procesie, Rapira usunęła następujące rodziny metryk dla poszczególnych procesów z `/metrics`:

- `rapira_worker_exits_total`
- `rapira_worker_rss_bytes`
- `rapira_worker_pss_bytes`

Usuń te serie z paneli Prometheus i reguł alertów. Monitoruj pamięć procesu za pomocą metryk kontenera lub hosta. Zobacz [Metryki i kontrole stanu](/pl/docs/observability/).

#### 5. Nie przechowuj `$call->getResponseMetadata()` po zakończeniu wywołania {icon="warning"}

We wtyczce gRPC metoda `$call->getResponseMetadata()` zwraca teraz sam obiekt wywołania (`UnaryCall` lub `ServerStreamingCall`). Nie zapisuj tej wartości zwracanej we właściwości ani w zmiennej statycznej między iteracjami.

```php
$call->getResponseMetadata()->addHeader('x-server', 'rapira');
$call->respond($payload);
```

Zobacz [Metadane](/pl/docs/grpc/#metadata).

#### 6. Waliduj nagłówki `Content-Length` w trybie HTTP Dispatcher {icon="warning"}

Metoda `Exchange::writeHead()` rzuca teraz `\ValueError`, jeśli `content-length` powtarza się lub nie jest nieujemną liczbą całkowitą. Usuń powtórzone wpisy `Content-Length` przed wywołaniem `writeHead()`. Zobacz [Tryb Dispatcher](/pl/docs/dispatcher/).

---

### Strumieniowanie z serwera w gRPC i zdalne zestawy deskryptorów {#v0-10-0-grpc icon="stream" badge="major"}

Rapira obsługuje teraz wywołania RPC strumieniowe z serwera przez gRPC, binarny gRPC-Web oraz strumieniowy Connect. `GrpcDispatcher::receive()` zwraca `UnaryCall` albo `ServerStreamingCall`.

Zdefiniuj metodę strumieniową z serwera w `proto/echo.proto` i zbuduj zestaw deskryptorów:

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

W dyspozytorze PHP sprawdź, czy `receive()` zwróciło `UnaryCall`, czy `ServerStreamingCall`. Przekaż obiekt `\Generator` zwracający za pomocą `yield` binarne ciągi protobuf do `ServerStreamingCall::respond()`:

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

Możesz wczytać `[grpc].descriptor_set` z adresu URL `http://` lub `https://` przy starcie. Interceptor `auth` weryfikuje tokeny bearer poprzez porównanie SHA-256 w czasie stałym:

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

Przetestuj punkt końcowy strumieniowania za pomocą `grpcurl`:

```sh
grpcurl -plaintext -H 'authorization: Bearer ci.deploy-token' -d '{"text":"hello"}' 127.0.0.1:50051 example.v1.Echo/Watch
```

Zobacz [Wywołania strumieniowe z serwera](/pl/docs/grpc/#server-streaming), [Wczytywanie zestawu deskryptorów z adresu URL](/pl/docs/grpc/#descriptor-set-url) oraz [Uwierzytelnianie](/pl/docs/grpc/#authentication).

### Pakowanie aplikacji przez `rapira pack` oraz VFS `/app` {#v0-10-0-pack icon="package" badge="major"}

Polecenie `rapira pack` osadza aplikację PHP, `rapira.toml` i opcjonalny `php.ini` w 64-bitowym pliku wykonywalnym `rapira` ELF dla Linuksa lub Mach-O dla macOS.

Spakuj katalog aplikacji i uruchom wynikowy plik wykonywalny bezpośrednio z pamięci:

```bash
rapira pack . -o dist/my-app --php-ini php.ini
./dist/my-app
```

Użyj [statycznej binarki dla Linuksa](/pl/docs/intro/installation/#static-linux) z opcją `--base`, aby utworzyć jeden samowystarczalny plik wykonywalny z osadzonym PHP i Twoją aplikacją:

```bash
rapira pack . -o dist/my-app --base ./rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira
./dist/my-app
```

> [!NOTE]
> **VFS `/app` w pamięci wymaga PHP 8.5 lub nowszego**
>
> W PHP 8.5 i PHP 8.6 spakowany plik wykonywalny montuje pliki tylko do odczytu w pamięci pod ścieżką `/app`, bez rozpakowywania na dysk. Obsługuje strumienie PHP, `stat`, `glob`, `SplFileInfo`, `SplFileObject`, `opcache.preload`, `open_basedir`, pliki statyczne oraz `Exchange::sendFile()`.

W PHP 8.4, lub gdy aplikacja potrzebuje plików na dysku, rozpakuj paczkę jednorazowo za pomocą `--extract-dir` lub `RAPIRA_EXTRACT_DIR`:

```bash
./dist/my-app --extract-dir /var/cache/my-app
```

Zobacz [Pakowanie aplikacji](/pl/docs/packing/), [VFS `/app` w pamięci](/pl/docs/packing/#vfs) oraz [Rozpakowanie na dysk](/pl/docs/packing/#extract-dir).

### Jednoprocesowe środowisko wykonawcze ZTS i kontrola pul {#v0-10-0-runtime icon="layers" badge="major"}

Wersja v0.10 dodaje zmienne środowiskowe dla poszczególnych pul, zegary wykonywania CPU, opóźnienie po nieudanych rozruchach, inspekcję żywych obiektów i skoordynowane przeładowania OPcache.

Skonfiguruj zmienne środowiskowe puli, pomiar czasu CPU i limity rozruchu w `rapira.toml`:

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

Sprawdzaj żywe obiekty PHP w trybach Worker i Dispatcher bez dodawania silnych referencji:

```php
$counts = \Rapira\count_objects();
\Rapira\log('live objects', \Rapira\LogLevel::Info, [
    'orders' => $counts[App\Order::class] ?? 0,
]);

$instances = \Rapira\get_objects([App\Order::class]);
foreach ($instances as $order => $_) {
    // Sprawdzaj zachowane obiekty przez słabe referencje.
}
```

Przełącz wydanie wdrożone przez dowiązanie symboliczne i przeładuj każdą pulę ze skoordynowanym resetem OPcache:

```bash
ln -sfn /srv/releases/2026-12-03 /srv/current
kill -HUP "$(cat /run/rapira.pid)"
```

Zobacz [Model procesów](/pl/docs/process-model/), [Tabela `[http.pool]`](/pl/docs/configuration/#http-pool), [Tabela `[http.pool.env]`](/pl/docs/configuration/#http-pool-env), [Inspekcja żywych obiektów](/pl/docs/worker/#object-inspection) oraz [Kody wyjścia](/pl/docs/cli/#exit-codes).

### Middleware kompresji HTTP i wydajność I/O {#v0-10-0-http icon="bolt"}

Połączenia HTTP działają teraz w dedykowanych jednowątkowych shardach I/O `LocalSet` ze strumieniowym parsowaniem multipart i bezkopiowymi fragmentami surowej treści.

Włącz wbudowaną kompresję odpowiedzi `zstd` i `gzip` przez `"compress"` w `http.middleware`:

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
> Umieść `"compress"` przed `"static"` w `http.middleware`, aby kompresować zarówno pliki statyczne, jak i odpowiedzi PHP.

Zweryfikuj kompresję za pomocą `curl`:

```bash
curl -i -H 'Accept-Encoding: zstd, gzip' http://127.0.0.1:8000/app.js
```

`static_files` współdzieli pamięć podręczną plików w procesie serwera i wykrywa atomowe zmiany nazw po numerze i-węzła oraz identyfikatorze urządzenia. Ogranicza również dowiązania symboliczne do skonfigurowanego katalogu głównego plików statycznych zarówno na dysku, jak i w VFS `/app`.

Zobacz [Tabela `[http.compress]`](/pl/docs/configuration/#http-compress), [Żądania i odpowiedzi HTTP](/pl/docs/http/) oraz [Pliki statyczne](/pl/docs/static-files/).

### Statyczne binarki dla Linuksa, obrazy Distroless i PHP 8.6 {#v0-10-0-distribution icon="download"}

Wersja v0.10 dodaje kompilacje PHP 8.6 oraz statyczne jednobinarne archiwa dla Linuksa (`-static.tar.gz` dla PHP 8.5 i 8.6). Dostarcza także obrazy kontenerów Distroless bez uprawnień roota oparte na `gcr.io/distroless/cc-debian13:nonroot`. Obrazy kontenerów przebudowują się automatycznie po aktualizacji obrazów bazowych PHP lub Distroless.

Pobierz i zweryfikuj statyczną binarkę dla Linuksa:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-SHA256SUMS.txt
sha256sum -c --ignore-missing rapira-v0.10.0-SHA256SUMS.txt
tar xzf rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
./rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira --version
```

Uruchom aplikację w kontenerze Distroless tylko do odczytu:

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

Zobacz [Statyczne binarki dla Linuksa](/pl/docs/intro/installation/#static-linux), [Distroless](/pl/docs/intro/installation/#distroless) oraz [Pobierz](/pl/download/).

## Wcześniejsze wydania {#earlier-releases}

- **[v0.9.2](https://github.com/rapira-rs/rapira/releases/tag/v0.9.2)** (2026-11-01): Ponowne uruchamianie aplikacji po osiągnięciu `max_requests` i przy przeładowaniu, `HttpDispatcherInfo::serverName()` i `serverPort()`, poprawki wygaszania HTTP/gRPC oraz rozszerzenie Sodium. Przeczytaj [wpis o Rapirze 0.9.2](/pl/blog/rapira-0-9-2/).
- **[v0.9.1](https://github.com/rapira-rs/rapira/releases/tag/v0.9.1)** (2026-10-07): Naprawiono awarie `isCancelled()` i `isFinalized()` w kompilacjach wydaniowych x86-64 oraz obsługę nagłówków HTTP/1.1 `Transfer-Encoding` i `Connection`.
- **[v0.9.0](https://github.com/rapira-rs/rapira/releases/tag/v0.9.0)** (2026-10-05): Niezależne pule workerów HTTP i gRPC, unarna wtyczka gRPC/gRPC-Web/Connect z uwierzytelnianiem tokenem bearer, metryki Prometheus `/metrics`, sondy `/livez` i `/readyz` oraz wbudowane rozszerzenia PHP.
- **[v0.8.1](https://github.com/rapira-rs/rapira/releases/tag/v0.8.1)** (2026-09-05): Ulepszony podział połączeń HTTP między workerami na Linuksie.
- **[v0.8.0](https://github.com/rapira-rs/rapira/releases/tag/v0.8.0)** (2026-09-02): Serwer HTTP/1.1 oparty na Hyper i Tower, API czasu wykonania `\Rapira\Mode` oraz serwowanie plików statycznych z pamięcią podręczną w pamięci.
