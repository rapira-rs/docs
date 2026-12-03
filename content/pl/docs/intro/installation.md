---
title: Instalacja
description: "Zainstaluj Rapirę z pakietu deb, RPM lub archiwum tar. Sprawdź sumę kontrolną. Sprawdź, jaką kompilację libphp zawiera artefakt."
---

Każdy pakiet lub archiwum dla Linuksa lub macOS zawiera plik binarny `rapira` i jej bezpieczną wątkowo (ZTS) bibliotekę interpretera `libphp`. Serwer ładuje tę bibliotekę do swojego procesu. Te pakiety i archiwa nie zawierają polecenia `php`, php-fpm ani katalogu z plikami ini. Rapira nie wymaga systemowej instalacji PHP. Pliki ZIP dla Windowsa opisuje sekcja [Windows](#windows).

<section class="faq-section">
<details class="faq-item">
<summary>Czym jest <code>libphp</code> i czym różni się od polecenia <code>php</code>?</summary>
<div class="faq-answer">

PHP buduje kilka interfejsów do swojego silnika. Te interfejsy to Server Application Programming Interfaces, czyli SAPI. Każdy używa silnika Zend i rozszerzeń, ale ma inny interfejs programu:

| SAPI | Co powstaje | Kto steruje |
| --- | --- | --- |
| CLI | polecenie `php` | PHP: uruchamia się, wykonuje skrypt, kończy pracę. |
| FPM | `php-fpm` | PHP: nasłuchuje na gnieździe i utrzymuje pulę workerów. |
| embed | `libphp.so` | Program hosta: wywołuje interpreter jak każdą inną bibliotekę. |

Rapira zawiera SAPI embed, ponieważ to serwer steruje żądaniami. Polecenie `php` używa innego SAPI, więc artefakty go nie zawierają.

</div>
</details>
<details class="faq-item">
<summary>Dlaczego Rapira zawiera własną <code>libphp</code>?</summary>
<div class="faq-answer">

PHP musi użyć `--enable-embed=shared`, aby utworzyć `libphp.so`. Niewiele dystrybucji udostępnia taką kompilację. Fedora i RHEL udostępniają `php-embedded`, a Arch udostępnia `php-embed`. Deb.sury.org udostępnia `libphpX.Y-embed` dla Debiana i Ubuntu.

Te pakiety mają stałe wersje PHP i stałe zestawy rozszerzeń. PHP z Homebrew nie zawiera SAPI embed. Dlatego każde wydanie Rapiry buduje `libphp` z oficjalnego archiwum źródeł PHP i dołącza ją do pliku binarnego.

</div>
</details>
<details class="faq-item">
<summary>Co znaczy „PHP działa wewnątrz procesu Rapiry”?</summary>
<div class="faq-answer">

Podczas inicjalizacji proces `rapira` ładuje `libphp` do swojej przestrzeni adresowej. Rapira wywołuje funkcje PHP w tym samym procesie. Nie używa gniazda, FastCGI ani serializacji żądań. Biblioteka pozostaje osobnym plikiem obok pliku binarnego. Dlatego nie przenoś pliku binarnego bez biblioteki. Zobacz [Archiwa tar na Linuksie i macOS](#archiwa-tar-na-linuksie-i-macos).

</div>
</details>
</section>

## Wybór wersji PHP

Nazwa każdego pliku do pobrania zawiera `php8.4`, `php8.5` lub `php8.6`. Ten tekst określa wersję pomocniczą PHP w jego `libphp`. Wybierz 8.5 lub 8.6, chyba że zależność aplikacji wymaga 8.4.

Wiele workerów z włączonym OPcache wymaga [poprawki blokowania wątków w PHP](https://github.com/php/php-src/commit/36c6d1f500f7ec477f6eae0b0f5c46b041d82347). Rapira sprawdza wersję PHP 8.4.29, 8.5.14 lub 8.6.1 albo nowszą w każdej wersji pomocniczej. W starszych wydaniach poprawkowych (takich jak PHP 8.6.0) uruchomienie kończy się błędem z kodem wyjścia `1`, gdy OPcache jest włączony, a łączna liczba workerów we wszystkich pulach przekracza `1`. Ponieważ PHP 8.5 i PHP 8.6 domyślnie włączają OPcache, zaktualizuj do poprawionego wydania, ustaw łączną liczbę workerów na `1` albo ustaw `opcache.enable = 0` w `php.ini`.

Rapira nie używa ani nie zmienia istniejącego systemowego PHP, puli php-fpm ani PHP z Homebrew. Composer, `bin/console` i `artisan` nadal używają systemowego PHP CLI.

<section class="faq-section">
<details class="faq-item">
<summary>Dlaczego każda wersja PHP ma osobną kompilację Rapiry?</summary>
<div class="faq-answer">

`libphp` w artefakcie jest częścią kompilacji i nie jest wymienna. Plik binarny `rapira` jest zlinkowany z jedną konkretną biblioteką. ABI PHP zmienia się między wersjami pomocniczymi. Dlatego jedna kompilacja Rapiry obsługuje jedną wersję pomocniczą PHP. Nazwa pliku określa tę wersję. Nie musisz instalować PHP ani konfigurować `php-config`.

</div>
</details>
<details class="faq-item">
<summary>Jak przełączyć wersję pomocniczą PHP?</summary>
<div class="faq-answer">

Zainstaluj pakiet dla drugiej wersji PHP. Menedżer pakietów zastąpi zainstalowany pakiet Rapiry. Oba pakiety używają tych samych ścieżek. Deklarują `provides`, `conflicts` i `replaces`, a w RPM `obsoletes`. Instalacje z archiwów używają osobnych katalogów i mogą istnieć jednocześnie. Uruchamiaj każdą wersję z jej własnej ścieżki.

</div>
</details>
</section>

## Artefakty wydania

Pliki dla Linuksa i macOS znajdują się na [stronie wydań Rapiry](https://github.com/rapira-rs/rapira/releases). Pliki dla Windowsa znajdują się na [stronie wydań Rapiry dla Windowsa](https://github.com/rapira-rs/rapira-windows/releases). Na [stronie pobierania](/pl/download) wybierz system operacyjny, architekturę, wersję PHP i format pakietu. Strona pokazuje też wartość SHA-256. Każdy artefakt `php8.5` ma odpowiadające mu artefakty `php8.4` i `php8.6`.

Na Linuksie użyj pakietu, aby uzyskać standardowe lokalizacje plików i automatyczne zależności bibliotek. Użyj archiwum dla jednego katalogu, obrazu kontenera, artefaktu wdrożenia lub instalacji bez uprawnień roota. Otagowane wydania dostarczają także [statyczne binarki dla Linuksa](#static-linux) dla PHP 8.5 i PHP 8.6, które nie wymagają katalogu `lib/rapira/`. Standardowe archiwa dla Linuksa wymagają też bibliotek systemowych. Ich listę znajdziesz w sekcji [Archiwa tar na Linuksie i macOS](#archiwa-tar-na-linuksie-i-macos).

Przed instalacją sprawdź plik za pomocą `rapira-v0.10.0-SHA256SUMS.txt`. Zobacz [Weryfikacja sum kontrolnych](#weryfikacja-sum-kontrolnych).

<section class="faq-section">
<details class="faq-item">
<summary>Dlaczego trzeba sprawdzić sumę kontrolną przed instalacją?</summary>
<div class="faq-answer">

Pakiety `.deb` i `.rpm` wykonują skrypty instalacyjne jako root. Zmieniony pakiet może wykonać niepożądany kod z uprawnieniami roota. Weryfikacja sumy kontrolnej wykrywa zmieniony pakiet przed instalacją.

</div>
</details>
</section>

## Debian i Ubuntu

Pobierz plik `.deb`. Zainstaluj go przez `apt`, podając jego ścieżkę:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-php8.5_0.10.0-1_amd64.deb
sudo apt install ./rapira-php8.5_0.10.0-1_amd64.deb
rapira --version
```

Pakiet instaluje serwer bez jednostki usługi, pliku konfiguracyjnego i katalogu z plikami ini. Konfigurację systemd opisuje strona [Wdrożenie produkcyjne](/pl/docs/deployment).

Pakiety PHP 8.4 i PHP 8.5 wymagają glibc 2.34 oraz OpenSSL 3.0 lub nowszego, na przykład **Debian 12 i Ubuntu 22.04**. Pakiety PHP 8.6 wymagają OpenSSL 3.3 lub nowszego, na przykład **Debian 13 i Ubuntu 26.04**. Na Debianie 12 i Ubuntu 24.04 używaj PHP 8.4 lub PHP 8.5 albo zaktualizuj OpenSSL.

<section class="faq-section">
<details class="faq-item">
<summary>Dlaczego ścieżka pliku zaczyna się od <code>./</code>?</summary>
<div class="faq-answer">

Początkowe `./` mówi aptowi, aby użył pliku lokalnego zamiast nazwy pakietu z repozytorium.

</div>
</details>
<details class="faq-item">
<summary>Jakie pliki instaluje pakiet?</summary>
<div class="faq-answer">

Pakiet instaluje `/usr/bin/rapira`, `/usr/lib/rapira/libphp.so` oraz biblioteki wymagane przez `libphp.so` w `/usr/lib/rapira/`. Na PHP 8.4 instaluje też `/usr/lib/rapira/opcache.so`. Licencję i README instaluje w `/usr/share/doc/rapira/`.

</div>
</details>
</section>

## RHEL, Rocky i Fedora

Zainstaluj pakiet RPM przez `dnf`:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-php8.5-0.10.0-1.x86_64.rpm
sudo dnf install ./rapira-php8.5-0.10.0-1.x86_64.rpm
rapira --version
```

Pakiety RPM dla PHP 8.4 i PHP 8.5 wymagają glibc 2.34 oraz OpenSSL 3.0 lub nowszego, na przykład **RHEL 9**, Rocky 9, AlmaLinux 9 i Fedora. Pakiety RPM dla PHP 8.6 wymagają OpenSSL 3.3 oraz **RHEL 9.7** lub nowszego.

## Archiwa tar na Linuksie i macOS

Archiwum rozpakowuje się do jednego katalogu, który zawiera cały serwer:

```text
rapira-v0.10.0-php8.5-linux-x86_64/
├── bin/rapira
├── lib/rapira/
├── share/php/PHP_VERSION.txt
├── README.md
└── LICENSE
```

Na Linuksie katalog `lib/rapira` zawiera `libphp.so` i wymagane przez nią biblioteki. Na PHP 8.4 katalog `lib/rapira` zawiera też `opcache.so` na Linuksie i macOS.

Przenieś katalog do jego stałej lokalizacji. Dodaj dowiązanie symboliczne do pliku binarnego w `PATH`:

{{< code-group >}}
{{< code-tab label="Linux" >}}
```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-php8.5-linux-x86_64.tar.gz
tar xzf rapira-v0.10.0-php8.5-linux-x86_64.tar.gz
sudo mv rapira-v0.10.0-php8.5-linux-x86_64 /opt/rapira
sudo ln -s /opt/rapira/bin/rapira /usr/local/bin/rapira
rapira --version
```
{{< /code-tab >}}
{{< code-tab label="macOS" >}}
```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-php8.5-macos-aarch64.tar.gz
tar xzf rapira-v0.10.0-php8.5-macos-aarch64.tar.gz
sudo mv rapira-v0.10.0-php8.5-macos-aarch64 /opt/rapira
sudo ln -s /opt/rapira/bin/rapira /usr/local/bin/rapira
rapira --version
```
{{< /code-tab >}}
{{< /code-group >}}

### Statyczne binarki dla Linuksa {#static-linux}

Otagowane wydania zawierają również statyczne archiwa dla Linuksa z PHP 8.5 i PHP 8.6 dla architektur `x86_64` i `aarch64` (`-static.tar.gz`). Każde archiwum linkuje `libphp.a` oraz biblioteki jej rozszerzeń w jeden plik binarny `rapira`, bez katalogu `lib/rapira/`. Buildy nocne nie zawierają archiwów statycznych.

Pobierz, rozpakuj i zainstaluj plik binarny w dowolnym katalogu z `PATH`:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
tar xzf rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
sudo install -m 0755 rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira /usr/local/bin/rapira
rapira --version
```

Statyczny plik binarny wymaga glibc 2.34 lub nowszego na hoście. Eksportuje symbole PHP, dzięki czemu zewnętrzne rozszerzenia ładowane przez `dlopen()` nadal mogą się załadować. Gdy zmienne `SSL_CERT_FILE` i `SSL_CERT_DIR` nie są ustawione, Rapira sprawdza standardowe systemowe ścieżki pakietu CA przy starcie. Połącz statyczną binarkę z [`rapira pack`](/pl/docs/packing), aby zbudować pojedynczy samowystarczalny plik wykonywalny dla swojej aplikacji PHP.

### Instalacja bez uprawnień roota

Przy instalacji bez uprawnień roota zachowaj cały katalog w katalogu domowym. Utwórz dowiązanie symboliczne w `~/.local/bin`:

```bash
mkdir -p "$HOME/.local/opt" "$HOME/.local/bin"
mv rapira-v0.10.0-php8.5-linux-x86_64 "$HOME/.local/opt/rapira"
ln -s "$HOME/.local/opt/rapira/bin/rapira" "$HOME/.local/bin/rapira"
"$HOME/.local/bin/rapira" --version
```

W systemie macOS zastąp nazwę katalogu źródłowego nazwą rozpakowanego katalogu macOS. Dodaj `$HOME/.local/bin` do `PATH`, jeśli powłoka nie zawiera jeszcze tego katalogu.

> [!WARNING]
> Plik binarny używa ścieżki względnej, aby znaleźć swój interpreter. Przenoś cały katalog razem. Nie kopiuj samego `bin/rapira` do `/usr/local/bin/`. Użyj dowiązania symbolicznego, jak pokazano powyżej.

<section class="faq-section">
<details class="faq-item">
<summary>Dlaczego dowiązanie symboliczne działa, a kopia pliku binarnego nie?</summary>
<div class="faq-answer">

Plik binarny zawiera **względny rpath** do interpretera. Linux używa `$ORIGIN/../lib/rapira`, a macOS używa `@loader_path/../lib/rapira`. Loader rozwiązuje dowiązanie symboliczne przed rozwiązaniem rpath. Dlatego rpath zaczyna się od rzeczywistej lokalizacji pliku binarnego. Kopia w `/usr/local/bin` nie ma obok siebie katalogu `lib/rapira` i nie może znaleźć interpretera.

</div>
</details>
<details class="faq-item">
<summary>Jakich bibliotek systemowych potrzebuje archiwum?</summary>
<div class="faq-answer">

Na macOS katalog `lib/rapira` zawiera `libphp.dylib` i wszystkie wymagane biblioteki niesystemowe. Katalog jest samowystarczalny.

Na Linuksie katalog `lib/rapira` zawiera `libphp.so` i biblioteki z jej kompilacji, takie jak ICU, libxml2, SQLite, Oniguruma i libpq. System musi udostępniać OpenSSL 3.0 (OpenSSL 3.3 lub nowszy dla PHP 8.6), libcurl, zlib i libstdc++. Pakiety deb i RPM deklarują te biblioteki, glibc i libgcc jako zależności.

</div>
</details>
</section>

## Weryfikacja sum kontrolnych

Każde wydanie dla Linuksa i macOS ma jeden plik z sumami kontrolnymi dla wszystkich plików wydania. Sprawdź tylko pobrany plik. Na Linuksie użyj `--ignore-missing`. Na macOS użyj `grep`, aby przekazać wybraną linię do `shasum`:

{{< code-group >}}
{{< code-tab label="Linux" >}}
```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-SHA256SUMS.txt
sha256sum -c --ignore-missing rapira-v0.10.0-SHA256SUMS.txt
```
{{< /code-tab >}}
{{< code-tab label="macOS" >}}
```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-SHA256SUMS.txt
grep rapira-v0.10.0-php8.5-macos-aarch64.tar.gz rapira-v0.10.0-SHA256SUMS.txt | shasum -a 256 -c
```
{{< /code-tab >}}
{{< /code-group >}}

## Docker

Obraz kontenera `ghcr.io/rapira-rs/rapira` zawiera Rapirę, PHP bezpieczne wątkowo (ZTS) i popularne rozszerzenia PHP na Debianie Trixie. Dodaj swoją aplikację do obrazu:

> [!NOTE]
> **Aktualizujesz z v0.9?** Obraz jest teraz kompletnym obrazem Debiana Trixie z ZTS PHP zamiast pakietu `scratch` dla `COPY --from`. Pomija także rozszerzenie `redis`. Zobacz [Zmiany niezgodne wstecz i aktualizacja](/pl/docs/releases/#v0-10-0-breaking-changes).

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.5
COPY . /app
```

Obraz uruchamia `rapira serve /app/rapira.toml`. Uruchom kontener poleceniem `docker run --init`, aby proces init usuwał zakończone procesy potomne. Katalog aplikacji zawiera plik `rapira.toml`:

```toml
[http]
listen = ":8000"

[http.pool]
entrypoint = "/app/public/index.php"
mode = "classic"
```

Obraz zawiera `/usr/local/bin/rapira` i PHP w `/usr/local`, w tym `/usr/local/lib/libphp.so`. Zmienna środowiskowa `PHP_VERSION` zawiera wersję poprawkową PHP. W PHP 8.4 OPcache jest osobnym plikiem `opcache.so` z plikiem INI, który go włącza. W PHP 8.5 i PHP 8.6 OPcache jest częścią `libphp.so`.

Wszystkie obrazy zawierają `bcmath`, `intl`, `mbstring`, `pdo_pgsql`, `pgsql` i `sodium`. Obrazy PHP 8.4 i PHP 8.5 zawierają też `igbinary`. Rapira nie dołącza rozszerzenia `redis`.

Obraz zachowuje polecenia pomocnicze oficjalnego obrazu PHP: `docker-php-ext-install`, `docker-php-ext-enable`, `docker-php-ext-configure`, `docker-php-source` i `docker-php-entrypoint`. Używaj rozszerzeń zgodnych z ZTS, gdy dodajesz je do obrazu poleceniem `docker-php-ext-install`:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.5
RUN docker-php-ext-install pdo_mysql
COPY . /app
```

Obrazy PHP 8.6 nie mają poleceń `pecl` i `pear`, tak jak oficjalny obraz PHP 8.6.

Każdy tag określa swoją wersję pomocniczą PHP. Te tagi obsługują amd64 i arm64:

| Tag | Na co wskazuje |
| --- | --- |
| `X.Y.Z-php8.4`, `X.Y.Z-php8.5`, `X.Y.Z-php8.6` | Jedno wydanie. Dla najnowszego wydania aktualizacja PHP przenosi ten tag na nowy build. |
| `X.Y-php8.4`, `X.Y-php8.5`, `X.Y-php8.6` | Najnowsze stabilne wydanie z wersją `X.Y`. |
| `php8.4`, `php8.5`, `php8.6` | Najnowsze stabilne wydanie. |
| `nightly-php8.4`, `nightly-php8.5`, `nightly-php8.6` | Najnowszy build nocny. |
| `X.Y.Z-php8.4-distroless`, `X.Y.Z-php8.5-distroless`, `X.Y.Z-php8.6-distroless` | Jedno wydanie na Distroless Debian 13 (`nonroot`). |
| `X.Y-php8.4-distroless`, `X.Y-php8.5-distroless`, `X.Y-php8.6-distroless` | Najnowsze stabilne wydanie Distroless z wersją `X.Y`. |
| `php8.4-distroless`, `php8.5-distroless`, `php8.6-distroless` | Najnowsze stabilne wydanie Distroless. |
| `nightly-php8.4-distroless`, `nightly-php8.5-distroless`, `nightly-php8.6-distroless` | Najnowszy build nocny Distroless. |

Rejestr zawiera też tagi dla konkretnej architektury, na przykład `X.Y.Z-php8.5-amd64`, `X.Y.Z-php8.5-arm64`, `X.Y.Z-php8.5-distroless-amd64` i `X.Y.Z-php8.5-distroless-arm64`.

Tag `latest` nie istnieje. Każda kompilacja Rapiry używa nagłówków jednej wersji pomocniczej PHP. Rapira nie uruchamia się z `libphp.so` z innej wersji pomocniczej PHP. Dlatego każdy tag nazywa wersję pomocniczą PHP, którą zawiera.

### Obrazy bazowe

Rapira buduje swoje standardowe obrazy na [oficjalnych obrazach PHP](https://hub.docker.com/_/php) na Debianie Trixie: `php:8.4-zts-trixie`, `php:8.5-zts-trixie` i `php:8.6-cli-trixie`. Oficjalny obraz PHP 8.6 CLI zawiera ZTS oraz bibliotekę embed.

### Obrazy Distroless {#distroless}

Tagi `-distroless` używają `gcr.io/distroless/cc-debian13:nonroot` jako etapu końcowego. Każdy obraz zawiera `/usr/local/bin/rapira`, `/usr/local/lib/libphp.so`, te same dołączone rozszerzenia PHP co obraz standardowy, `/usr/local/etc/php/conf.d`, certyfikaty CA (`/etc/ssl/certs/ca-certificates.crt`) oraz dane stref czasowych. Kontener działa jako UID `65532` (`nonroot`) z `WORKDIR /app` i uruchamia `rapira serve /app/rapira.toml`.

Obrazy Distroless nie zawierają `/bin/sh`, `apt`, polecenia `php` CLI ani `docker-php-ext-install`. Przygotuj zależności, pakiety Composera i cache frameworka w wieloetapowym pliku Dockerfile, a następnie skopiuj aplikację do obrazu Distroless:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6 AS builder
WORKDIR /app
COPY . /app
# Uruchom tutaj Composera i utwórz cache frameworka.

FROM ghcr.io/rapira-rs/rapira:php8.6-distroless
COPY --from=builder /app /app
```

Uruchom kontener z głównym systemem plików tylko do odczytu oraz zapisywalnym punktem montowania `/tmp`:

```bash
docker run --init --read-only --tmpfs /tmp:rw,mode=1777 -p 8000:8000 my-app
```

Jeśli aplikacja zapisuje w czasie działania pliki, takie jak logi, sesje lub cache, zamontuj te ścieżki z prawem zapisu albo użyj zewnętrznego magazynu i logowania na `stderr`. Gdy uruchamiasz bez `--read-only`, nadaj UID `65532` własność zapisywalnych katalogów za pomocą `COPY --from=builder --chown=65532:65532`.

Tryb Dispatcher domyślnie zapisuje tymczasowo przesyłane pliki multipart w `/tmp`, więc `/tmp` musi być zapisywalny, chyba że `http.uploads.dir` wskazuje inny zapisywalny punkt montowania. Ponieważ `/bin/sh` nie istnieje, funkcje PHP `exec()`, `shell_exec()`, `system()`, `passthru()`, `popen()` oraz `proc_open()` w formie tekstowej kończą się błędem `ENOENT`; przy bezpośrednim uruchamianiu pliku wykonywalnego użyj `proc_open()` w formie tablicy.

Na PHP 8.5 i PHP 8.6 możesz też uruchomić `rapira pack` na etapie budowania i skopiować wyłącznie spakowany plik binarny do obrazu Distroless, bez katalogu `/app` w obrazie końcowym. Zobacz [Pakowanie aplikacji](/pl/docs/packing).

### Aktualizacje po wydaniach PHP

Workflow GitHub Actions co 15 minut sprawdza skrót każdego oficjalnego obrazu PHP oraz `gcr.io/distroless/cc-debian13:nonroot`. Gdy obraz bazowy się zmieni, workflow buduje ponownie najnowsze wydanie Rapiry na tym obrazie i przenosi jego tagi. Dzięki temu obrazy dostają wydania poprawkowe PHP i poprawki pakietów Debiana bez nowego wydania Rapiry.

<section class="faq-section">
<details class="faq-item">
<summary>Na co wskazuje tag nocny?</summary>
<div class="faq-answer">

Każdy udany przebieg CI na `main` buduje obrazy z tego commita. Build dostaje niezmienny tag `X.Y.Z-nightly.<short-sha>-php8.5`. `X.Y.Z` to wersja repozytorium. `<short-sha>` to pierwsze siedem znaków identyfikatora commita. Tag `nightly-php8.5` wskazuje na ten build. Rejestr przechowuje dziesięć najnowszych buildów nocnych.

</div>
</details>
</section>

## Kompilacja libphp

Pakiety i archiwa wydań dla Linuksa i macOS używają `libphp` zbudowanej z `--disable-all` i następującym stałym zestawem rozszerzeń:

- **Podstawa runtime'u**: session, filter, mbstring, iconv, ctype, tokenizer, fileinfo, phar, posix.
- **OPcache** oraz PCRE z włączonym JIT. Na PHP 8.4 OPcache jest osobnym plikiem `opcache.so`. Zobacz [php.ini](#php-ini).
- **Sieć i kompresja**: openssl, curl, zlib, sockets, ftp.
- **XML**: libxml, dom, xml, simplexml, xmlreader, xmlwriter.
- **Bazy danych**: PDO z `pdo_sqlite` i `pdo_pgsql`, a także `sqlite3` i `pgsql`.
- **Arytmetyka dziesiętna i internacjonalizacja**: bcmath i intl.
- **Serializacja**: igbinary na PHP 8.4 i PHP 8.5. Rapira nie dołącza rozszerzenia `redis`.
- **Kryptografia**: sodium.
- **Pamięć współdzielona i System V IPC**: shmop, sysvmsg, sysvsem, sysvshm.
- **Daty, metadane obrazów i tłumaczenia**: calendar, exif, gettext.
- **Interfejs do funkcji zewnętrznych**: ffi.
- **Wymagane komponenty PHP**: Core, standard, SPL, date, json, hash, random, Reflection.

Dla innych rozszerzeń, takich jak `pdo_mysql`, APCu lub Imagick, zbuduj `libphp` z wymaganymi opcjami. Następnie skompiluj Rapirę z tą biblioteką. Zobacz [Budowanie ze źródeł](/pl/docs/intro/build-from-source).

Każdy artefakt używa wersji poprawkowej ze swojej serii PHP 8.4, PHP 8.5 lub PHP 8.6. W archiwum plik `share/php/PHP_VERSION.txt` zawiera dokładną wersję. Na działającym serwerze wersję podają `PHP_VERSION` i `phpinfo()`. Gdy ustawiona jest sekcja `[observability.metrics]`, wersję podaje też etykieta `php_version` metryki `rapira_build_info`. Zobacz [Metryki i kontrole stanu](/pl/docs/observability). `rapira --version` pokazuje tylko wersję Rapiry.

<section class="faq-section">
<details class="faq-item">
<summary>Dlaczego na PHP 8.4 <code>PHP_SAPI</code> zwraca <code>fastcgi</code>?</summary>
<div class="faq-answer">

Na PHP 8.4 OPcache uruchamia się tylko dla stałej listy nazw SAPI. Rapira rejestruje SAPI jako `fastcgi`, aby włączyć OPcache. PHP 8.5 i PHP 8.6 usunęły tę listę, więc `PHP_SAPI` i `php_sapi_name()` zwracają `rapira`. Wiersz *Server API* w `phpinfo()` pokazuje `Rapira` dla wszystkich wersji. Kod, który sprawdza `PHP_SAPI`, musi akceptować obie wartości.

</div>
</details>
</section>

## php.ini

Pakiety i archiwa dla Linuksa i macOS nie zawierają `php.ini`, a Rapira go nie tworzy. Bez tego pliku PHP używa swoich wbudowanych wartości domyślnych. Rapira zmienia dwie z nich: ustawia `display_errors=0` i `log_errors=1`. Wartość w `php.ini` zastępuje te dwa ustawienia. Zobacz [Logi](/pl/docs/logging). Ustaw `PHPRC` na plik lub katalog wyszukiwania:

```bash
PHPRC=/etc/rapira/php.ini rapira serve /etc/rapira/rapira.toml
```

Na PHP 8.4 OPcache jest osobnym plikiem `opcache.so` w `lib/rapira`. PHP nie ładuje tego pliku automatycznie. Dodaj jego ścieżkę bezwzględną do `php.ini`:

```ini
; pakiet deb lub RPM
zend_extension=/usr/lib/rapira/opcache.so
; archiwum w /opt/rapira
;zend_extension=/opt/rapira/lib/rapira/opcache.so
```

Na PHP 8.5 i PHP 8.6 OPcache jest częścią `libphp`. Ta linia nie jest potrzebna.

Spakowany plik wykonywalny ignoruje pliki `php.ini` hosta i `PHP_INI_SCAN_DIR`, chyba że zmienna `PHPRC` jest ustawiona i niepusta. Przekaż `--php-ini` do `rapira pack`, aby osadzić plik `php.ini` aplikacji. Zobacz [Pakowanie aplikacji](/pl/docs/packing#php-ini-opcache).

<section class="faq-section">
<details class="faq-item">
<summary>Gdzie PHP samo szuka <code>php.ini</code>?</summary>
<div class="faq-answer">

PHP najpierw sprawdza `PHPRC`. Potem sprawdza domyślną ścieżkę ustawioną podczas kompilacji PHP. W [statycznych binarkach dla Linuksa](#static-linux) ta domyślna ścieżka to `/etc/rapira/php` oraz `/etc/rapira/php/conf.d`. W kompilacjach dynamicznych ścieżka kompilacji zwykle nie istnieje w systemie docelowym. Rapira nie czyta `php.ini` z bieżącego katalogu.

</div>
</details>
<details class="faq-item">
<summary>Dlaczego plik nazywa się <code>php.ini</code>, a nie <code>php-rapira.ini</code>?</summary>
<div class="faq-answer">

PHP najpierw sprawdza `php-<sapi-name>.ini`, a potem `php.ini`. Nazwa SAPI to `fastcgi` na 8.4 oraz `rapira` na 8.5 i 8.6. Zwykły `php.ini` obsługuje wszystkie wersje.

</div>
</details>
</section>

## Dystrybucja

GitHub Releases zawiera archiwa, pakiety i pliki z sumami kontrolnymi. `ghcr.io/rapira-rs/rapira` zawiera obrazy kontenerów. Repozytorium apt ani yum nie jest jeszcze dostępne. Aby zaktualizować pakiet, pobierz i zainstaluj nową wersję. Menedżer pakietów zastąpi zainstalowaną wersję.

Aby zaktualizować archiwum, rozpakuj nowy katalog obok starego katalogu. Następnie zmień dowiązanie symboliczne. Zachowaj poprzedni katalog, jeśli musisz go przywrócić.

Każdy udany przebieg CI na `main` przesyła archiwa i plik z sumami kontrolnymi do przedwydania `nightly` w GitHub Releases, z wyjątkiem commitów wydania. Przedwydanie nie zawiera pakietów `.deb` ani `.rpm`. Build nocny nie jest wydaniem. Tagi nocne kontenerów opisuje sekcja [Docker](#docker). Link do buildów nocnych znajdziesz na [stronie pobierania](/pl/download).

Build dla macOS obsługuje **Apple Silicon** i **macOS 26 lub nowszy**. Minimalna wersja to główna wersja macOS runnera GitHub `macos-latest`, który buduje wydanie. Build używa podpisu ad hoc bez Developer ID i bez notaryzacji. macOS może poprosić o potwierdzenie przed pierwszym uruchomieniem. Build dla Intela nie istnieje.

## Windows {#windows}

[rapira-rs/rapira-windows](https://github.com/rapira-rs/rapira-windows) udostępnia kompilacje dla Windowsa do lokalnego developmentu. W produkcji używaj Linuksa lub macOS.

Kompilacja x64 obsługuje Windows 10, Windows 11 i Windows Server. Kompilacja ARM64 obsługuje Windows 11. Zainstaluj [Microsoft Visual C++ Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist) dla swojej architektury.

Uruchom to polecenie w Windows PowerShell 5.1 lub PowerShell 7:

```powershell
irm https://rapira.rs/install.ps1 | iex
```

Instalator wybiera architekturę i pobiera najnowsze stabilne wydanie z PHP 8.5. Weryfikuje sumę SHA256. Instaluje cały pakiet w `%LOCALAPPDATA%\Programs\Rapira` i dodaje ten katalog do zmiennej `PATH` użytkownika oraz bieżącego PowerShella. Odmawia instalacji, jeśli katalog docelowy już istnieje. Instalacja Rapiry nie wymaga uprawnień administratora.

Uruchom Rapirę z dowolnego katalogu:

```powershell
rapira serve C:\app\rapira.toml
```

Informacje o PHP 8.4, innym katalogu instalacji, konfiguracji i rozszerzeniach znajdziesz w [README dla Windowsa](https://github.com/rapira-rs/rapira-windows/blob/main/README.md).

Możesz też pobrać ZIP z [wydań dla Windowsa](https://github.com/rapira-rs/rapira-windows/releases). Zweryfikuj go za pomocą odpowiedniego pliku `rapira-v<VERSION>-windows-<x86_64|arm64>-SHA256SUMS.txt`. Wypakuj cały ZIP do jednego katalogu. Zachowaj razem `rapira.exe`, pasujące środowisko ZTS PHP, biblioteki DLL rozszerzeń i `php.ini`. Uruchom `.\rapira.exe` z tego katalogu.

[Szybki start](/pl/docs/intro/quickstart) wyjaśnia, jak obsłużyć pierwsze żądanie po instalacji pliku binarnego.
