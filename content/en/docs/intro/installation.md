---
title: Installation
description: Install Rapira from a deb, RPM, or tarball. Verify its checksum. Identify the included libphp build.
---

Each Linux or macOS package or tarball contains the `rapira` binary and its thread-safe (ZTS) `libphp` interpreter library. The server loads this library into its process. These packages and tarballs do not contain the `php` command, php-fpm, or an ini directory. Rapira does not require a system PHP installation. For Windows ZIP files, see [Windows](#windows).

<section class="faq-section">
<details class="faq-item">
<summary>What is <code>libphp</code>, and how does it differ from the PHP command?</summary>
<div class="faq-answer">

PHP builds several interfaces to its engine. These interfaces are Server Application Programming Interfaces, or SAPIs. Each uses the Zend engine and extensions, but it has a different program interface:

| SAPI | What it produces | Who is in charge |
| --- | --- | --- |
| CLI | the `php` command | PHP: it starts, runs a script, exits. |
| FPM | `php-fpm` | PHP: it listens on the socket and keeps a worker pool. |
| embed | `libphp.so` | The host program: it calls the interpreter like any other library. |

Rapira includes the embed SAPI because the server controls requests. The `php` command uses a different SAPI, so artifacts do not contain it.

</div>
</details>
<details class="faq-item">
<summary>Why does Rapira include its own <code>libphp</code>?</summary>
<div class="faq-answer">

PHP must use `--enable-embed=shared` to create `libphp.so`. Few distributions provide this build. Fedora and RHEL provide `php-embedded`, and Arch provides `php-embed`. Deb.sury.org provides `libphpX.Y-embed` for Debian and Ubuntu.

These packages have fixed PHP versions and extension sets. Homebrew PHP does not include the embed SAPI. Thus, each Rapira release builds `libphp` from an official PHP source archive and includes it with the binary.

</div>
</details>
<details class="faq-item">
<summary>What does &quot;PHP runs inside the Rapira process&quot; mean?</summary>
<div class="faq-answer">

During initialization, the `rapira` process loads `libphp` into its address space. Rapira calls PHP functions in the same process. It does not use a socket, FastCGI, or request serialization. The library remains a separate file next to the binary. Thus, do not move the binary without the library. See [Tarballs on Linux and macOS](#tarballs-on-linux-and-macos).

</div>
</details>
</section>

## Choosing a PHP version

Each download name contains `php8.4`, `php8.5`, or `php8.6`. This text identifies the PHP minor version of its `libphp`. Select 8.5 or 8.6 unless an application dependency requires 8.4.

Multiple workers with OPcache enabled require the [PHP thread-locking fix](https://github.com/php/php-src/commit/36c6d1f500f7ec477f6eae0b0f5c46b041d82347). Rapira checks for PHP 8.4.29, 8.5.14, or 8.6.1 or later in each minor version. On older patch releases (such as PHP 8.6.0), startup fails with exit code `1` whenever OPcache is enabled and total workers across all pools exceed `1`. Because PHP 8.5 and PHP 8.6 enable OPcache by default, upgrade to a fixed patch release, set total workers to `1`, or set `opcache.enable = 0` in `php.ini`.

Rapira does not use or change an existing system PHP, php-fpm pool, or Homebrew PHP. Composer, `bin/console`, and `artisan` continue to use the system PHP CLI.

<section class="faq-section">
<details class="faq-item">
<summary>Why does each PHP version get its own Rapira build?</summary>
<div class="faq-answer">

The artifact `libphp` is part of the build and is not interchangeable. The `rapira` binary links to one specific library. The PHP ABI changes between minor versions. Thus, one Rapira build supports one PHP minor version. The file name identifies this version. You do not need to install PHP or configure `php-config`.

</div>
</details>
<details class="faq-item">
<summary>How do I switch PHP minor versions?</summary>
<div class="faq-answer">

Install the package for the other PHP version. The package manager replaces the installed Rapira package. Both packages use the same paths. They declare `provides`, `conflicts`, and `replaces`, or `obsoletes` for RPM. Tarball installations use separate directories and can exist at the same time. Start each version from its own path.

</div>
</details>
</section>

## Release artifacts

The [Rapira releases page](https://github.com/rapira-rs/rapira/releases) contains Linux and macOS release files. The [Rapira Windows releases page](https://github.com/rapira-rs/rapira-windows/releases) contains Windows release files. Use the [download page](/download) to select the operating system, architecture, PHP version, and package format. It also shows the SHA-256 value. Each `php8.5` artifact has corresponding `php8.4` and `php8.6` artifacts.

On Linux, use a package for standard file locations and automatic library dependencies. Use a tarball for a single directory, container image, deployment artifact, or installation without root access. Tagged releases also ship [static Linux binaries](#static-linux) for PHP 8.5 and PHP 8.6 that need no `lib/rapira/` directory. Standard Linux tarballs also require system libraries. See [Tarballs on Linux and macOS](#tarballs-on-linux-and-macos) for the list.

Check the file with `rapira-v0.10.0-SHA256SUMS.txt` before installation. See [Verifying checksums](#verifying-checksums).

<section class="faq-section">
<details class="faq-item">
<summary>Why must I verify the checksum before installation?</summary>
<div class="faq-answer">

`.deb` and `.rpm` packages run installation scripts as root. A changed package could execute unwanted code with root permission. Checksum verification detects a changed package before installation.

</div>
</details>
</section>

## Debian and Ubuntu

Download the `.deb` file. Install it through `apt` with its path:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-php8.5_0.10.0-1_amd64.deb
sudo apt install ./rapira-php8.5_0.10.0-1_amd64.deb
rapira --version
```

The package installs the server without a service unit, configuration file, or ini directory. See [Running in production](/docs/deployment) to configure systemd.

PHP 8.4 and PHP 8.5 packages require glibc 2.34 and OpenSSL 3.0 or newer, such as **Debian 12 and Ubuntu 22.04**. PHP 8.6 packages require OpenSSL 3.3 or newer, such as **Debian 13 and Ubuntu 26.04**. Use PHP 8.4 or PHP 8.5 on Debian 12 and Ubuntu 24.04, or update OpenSSL.

<section class="faq-section">
<details class="faq-item">
<summary>Why does the file path start with <code>./</code>?</summary>
<div class="faq-answer">

The leading `./` tells apt to use a local file instead of a repository package name.

</div>
</details>
<details class="faq-item">
<summary>Which files does the package install?</summary>
<div class="faq-answer">

The package installs `/usr/bin/rapira`, `/usr/lib/rapira/libphp.so`, and the libraries that `libphp.so` needs under `/usr/lib/rapira/`. On PHP 8.4, it also installs `/usr/lib/rapira/opcache.so`. It installs the license and README under `/usr/share/doc/rapira/`.

</div>
</details>
</section>

## RHEL, Rocky and Fedora

Install the RPM through `dnf`:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-php8.5-0.10.0-1.x86_64.rpm
sudo dnf install ./rapira-php8.5-0.10.0-1.x86_64.rpm
rapira --version
```

PHP 8.4 and PHP 8.5 RPMs require glibc 2.34 and OpenSSL 3.0 or newer, such as **RHEL 9**, Rocky 9, AlmaLinux 9, and Fedora. PHP 8.6 RPMs require OpenSSL 3.3 and **RHEL 9.7** or newer.

## Tarballs on Linux and macOS

A tarball unpacks into a single directory that holds the whole server:

```text
rapira-v0.10.0-php8.5-linux-x86_64/
├── bin/rapira
├── lib/rapira/
├── share/php/PHP_VERSION.txt
├── README.md
└── LICENSE
```

On Linux, `lib/rapira` contains `libphp.so` and the libraries that it needs. On PHP 8.4, `lib/rapira` also contains `opcache.so` on Linux and macOS.

Move the directory to its permanent location. Add a symbolic link to the binary on `PATH`:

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

### Static Linux binaries {#static-linux}

Tagged releases also include static Linux archives for PHP 8.5 and PHP 8.6 on `x86_64` and `aarch64` (`-static.tar.gz`). Each archive links `libphp.a` and its extension libraries into one `rapira` binary, with no `lib/rapira/` directory. Nightly builds do not include static archives.

Download, extract, and install the binary anywhere on `PATH`:

```bash
curl -LO https://github.com/rapira-rs/rapira/releases/download/v0.10.0/rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
tar xzf rapira-v0.10.0-php8.6-linux-x86_64-static.tar.gz
sudo install -m 0755 rapira-v0.10.0-php8.6-linux-x86_64-static/bin/rapira /usr/local/bin/rapira
rapira --version
```

The static binary requires glibc 2.34 or newer on the host. It exports PHP symbols so external `dlopen()` extensions can still load. When `SSL_CERT_FILE` and `SSL_CERT_DIR` are unset, Rapira probes standard system CA bundle paths at startup. Combine a static binary with [`rapira pack`](/docs/packing) to build a single self-contained executable for your PHP application.

### Installation without root access

For an installation without root access, keep the complete directory in your home directory. Create a symbolic link in `~/.local/bin`:

```bash
mkdir -p "$HOME/.local/opt" "$HOME/.local/bin"
mv rapira-v0.10.0-php8.5-linux-x86_64 "$HOME/.local/opt/rapira"
ln -s "$HOME/.local/opt/rapira/bin/rapira" "$HOME/.local/bin/rapira"
"$HOME/.local/bin/rapira" --version
```

On macOS, replace the source directory name with the extracted macOS directory name. Add `$HOME/.local/bin` to `PATH` if the shell does not include it.

> [!WARNING]
> The binary uses a relative path to find its interpreter. Move the complete directory together. Do not copy only `bin/rapira` to `/usr/local/bin/`. Use a symbolic link as shown above.

<section class="faq-section">
<details class="faq-item">
<summary>Why does a symlink work when a copy of the binary does not?</summary>
<div class="faq-answer">

The binary contains a **relative rpath** to the interpreter. Linux uses `$ORIGIN/../lib/rapira`, and macOS uses `@loader_path/../lib/rapira`. The loader resolves a symbolic link before it resolves the rpath. Thus, the rpath starts from the actual binary location. A copy in `/usr/local/bin` has no adjacent `lib/rapira` directory and cannot find the interpreter.

</div>
</details>
<details class="faq-item">
<summary>Which system libraries does the tarball need?</summary>
<div class="faq-answer">

On macOS, `lib/rapira` contains `libphp.dylib` and all required non-system libraries. The directory is self-contained.

On Linux, `lib/rapira` contains `libphp.so` and the libraries from its build, such as ICU, libxml2, SQLite, Oniguruma, and libpq. The system must provide OpenSSL 3.0 (OpenSSL 3.3 or newer for PHP 8.6), libcurl, zlib, and libstdc++. The deb and RPM packages declare these libraries, glibc, and libgcc as dependencies.

</div>
</details>
</section>

## Verifying checksums

Each Linux and macOS release has one checksum file for all release files. Verify only the downloaded file. On Linux, use `--ignore-missing`. On macOS, use `grep` to pass the selected line to `shasum`:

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

The `ghcr.io/rapira-rs/rapira` container image contains Rapira, thread-safe (ZTS) PHP, and common PHP extensions on Debian Trixie. Add your application to the image:

> [!NOTE]
> **Upgrading from v0.9?** The image is now a complete Debian Trixie ZTS PHP image instead of a `scratch` payload for `COPY --from`. It also omits the `redis` extension. See [Breaking changes and how to upgrade](/docs/releases/#v0-10-0-breaking-changes).

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.5
COPY . /app
```

The image starts `rapira serve /app/rapira.toml`. Run the container with `docker run --init` so that an init process removes exited child processes. The application directory holds a `rapira.toml`:

```toml
[http]
listen = ":8000"

[http.pool]
entrypoint = "/app/public/index.php"
mode = "classic"
```

The image contains `/usr/local/bin/rapira` and PHP in `/usr/local`, with `/usr/local/lib/libphp.so`. The `PHP_VERSION` environment variable contains the PHP patch version. For PHP 8.4, OPcache is a separate `opcache.so` with an INI file that enables it. For PHP 8.5 and PHP 8.6, OPcache is part of `libphp.so`.

All images include `bcmath`, `intl`, `mbstring`, `pdo_pgsql`, `pgsql`, and `sodium`. The PHP 8.4 and PHP 8.5 images also include `igbinary`. Rapira does not bundle the `redis` extension.

The image keeps the helper commands of the official PHP image: `docker-php-ext-install`, `docker-php-ext-enable`, `docker-php-ext-configure`, `docker-php-source`, and `docker-php-entrypoint`. Use ZTS-compatible extensions when you add to the image with `docker-php-ext-install`:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.5
RUN docker-php-ext-install pdo_mysql
COPY . /app
```

The PHP 8.6 images have no `pecl` and `pear` commands, as in the official PHP 8.6 image.

Each tag identifies its PHP minor version. These tags support amd64 and arm64:

| Tag | What it points at |
| --- | --- |
| `X.Y.Z-php8.4`, `X.Y.Z-php8.5`, `X.Y.Z-php8.6` | One release. For the newest release, a PHP update moves this tag to a new build. |
| `X.Y-php8.4`, `X.Y-php8.5`, `X.Y-php8.6` | The newest stable release with that `X.Y` version. |
| `php8.4`, `php8.5`, `php8.6` | The newest stable release. |
| `nightly-php8.4`, `nightly-php8.5`, `nightly-php8.6` | The newest nightly build. |
| `X.Y.Z-php8.4-distroless`, `X.Y.Z-php8.5-distroless`, `X.Y.Z-php8.6-distroless` | One release on Distroless Debian 13 (`nonroot`). |
| `X.Y-php8.4-distroless`, `X.Y-php8.5-distroless`, `X.Y-php8.6-distroless` | The newest stable Distroless release with that `X.Y` version. |
| `php8.4-distroless`, `php8.5-distroless`, `php8.6-distroless` | The newest stable Distroless release. |
| `nightly-php8.4-distroless`, `nightly-php8.5-distroless`, `nightly-php8.6-distroless` | The newest nightly Distroless build. |

The registry also contains architecture-specific tags such as `X.Y.Z-php8.5-amd64`, `X.Y.Z-php8.5-arm64`, `X.Y.Z-php8.5-distroless-amd64`, and `X.Y.Z-php8.5-distroless-arm64`.

There is no `latest` tag. Each Rapira build uses the headers of one PHP minor version. Rapira does not start with a `libphp.so` from another PHP minor version. Thus, every tag names the PHP minor version that it contains.

### Base images

Rapira builds its standard images on the [official PHP images](https://hub.docker.com/_/php) on Debian Trixie: `php:8.4-zts-trixie`, `php:8.5-zts-trixie`, and `php:8.6-cli-trixie`. The official PHP 8.6 CLI image includes ZTS and the embed library.

### Distroless images {#distroless}

The `-distroless` tags use `gcr.io/distroless/cc-debian13:nonroot` as their final stage. Each image contains `/usr/local/bin/rapira`, `/usr/local/lib/libphp.so`, the same bundled PHP extensions as the standard image, `/usr/local/etc/php/conf.d`, CA certificates (`/etc/ssl/certs/ca-certificates.crt`), and time zone data. The container runs as UID `65532` (`nonroot`) with `WORKDIR /app` and starts `rapira serve /app/rapira.toml`.

Distroless images omit `/bin/sh`, `apt`, the `php` CLI command, and `docker-php-ext-install`. Build dependencies, Composer packages, and framework caches in a multi-stage Dockerfile, then copy the application into the Distroless image:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6 AS builder
WORKDIR /app
COPY . /app
# Run Composer and framework cache warmup here.

FROM ghcr.io/rapira-rs/rapira:php8.6-distroless
COPY --from=builder /app /app
```

Run the container with a read-only root filesystem and a writable `/tmp` mount:

```bash
docker run --init --read-only --tmpfs /tmp:rw,mode=1777 -p 8000:8000 my-app
```

If the application writes runtime files such as logs, sessions, or caches, mount those paths writable or use external storage and `stderr` logging. When you run without `--read-only`, give UID `65532` ownership of writable directories with `COPY --from=builder --chown=65532:65532`.

Dispatcher mode spools multipart uploads under `/tmp` by default, so `/tmp` must be writable unless `http.uploads.dir` points to another writable mount. Because `/bin/sh` is absent, PHP `exec()`, `shell_exec()`, `system()`, `passthru()`, `popen()`, and string-form `proc_open()` fail with `ENOENT`; use array-form `proc_open()` when spawning an executable directly.

On PHP 8.5 and PHP 8.6, you can also run `rapira pack` in the builder stage and copy only the packed binary into the Distroless image, with no `/app` directory in the final image. See [Packing an application](/docs/packing).

### Updates on PHP releases

A GitHub Actions workflow checks the digest of each official PHP image and `gcr.io/distroless/cc-debian13:nonroot` every 15 minutes. When a base image changes, the workflow builds the newest Rapira release again on that image and moves its tags. Thus, the images get PHP patch releases and Debian package fixes without a new Rapira release.

<section class="faq-section">
<details class="faq-item">
<summary>What does a nightly tag point at?</summary>
<div class="faq-answer">

Each successful CI run on `main` builds images from that commit. The build gets an immutable `X.Y.Z-nightly.<short-sha>-php8.5` tag. `X.Y.Z` is the repository version. `<short-sha>` is the first seven characters of the commit identifier. The `nightly-php8.5` tag points to that build. The registry keeps the ten newest nightly builds.

</div>
</details>
</section>

## The libphp build

Linux and macOS release packages and tarballs use `libphp` built with `--disable-all` and this fixed set of extensions:

- **Runtime basics**: session, filter, mbstring, iconv, ctype, tokenizer, fileinfo, phar, posix.
- **OPcache** and PCRE with JIT enabled. On PHP 8.4, OPcache is a separate `opcache.so` file. See [php.ini](#php-ini).
- **Networking and compression**: openssl, curl, zlib, sockets, ftp.
- **XML**: libxml, dom, xml, simplexml, xmlreader, xmlwriter.
- **Databases**: PDO with `pdo_sqlite` and `pdo_pgsql`, plus `sqlite3` and `pgsql`.
- **Decimal arithmetic and internationalization**: bcmath and intl.
- **Serialization**: igbinary on PHP 8.4 and PHP 8.5. Rapira does not bundle the `redis` extension.
- **Cryptography**: sodium.
- **Shared memory and System V IPC**: shmop, sysvmsg, sysvsem, sysvshm.
- **Dates, image metadata and translations**: calendar, exif, gettext.
- **Foreign function interface**: ffi.
- **Required PHP components**: Core, standard, SPL, date, json, hash, random, Reflection.

For other extensions, such as `pdo_mysql`, APCu, or Imagick, build `libphp` with the required options. Then compile Rapira against that library. See [Build from source](/docs/intro/build-from-source).

Each artifact uses a patch release in its PHP 8.4, PHP 8.5, or PHP 8.6 series. In a tarball, `share/php/PHP_VERSION.txt` contains the exact version. On a running server, `PHP_VERSION` and `phpinfo()` report it. When `[observability.metrics]` is set, the `php_version` label of the `rapira_build_info` metric also reports it. See [Metrics and health checks](/docs/observability). `rapira --version` shows only the Rapira version.

<section class="faq-section">
<details class="faq-item">
<summary>Why does <code>PHP_SAPI</code> return <code>fastcgi</code> on PHP 8.4?</summary>
<div class="faq-answer">

On PHP 8.4, OPcache starts only for a fixed list of SAPI names. Rapira registers the SAPI as `fastcgi` to enable OPcache. PHP 8.5 and PHP 8.6 removed this list, so `PHP_SAPI` and `php_sapi_name()` return `rapira`. The *Server API* line in `phpinfo()` shows `Rapira` for all versions. Code that checks `PHP_SAPI` must accept both values.

</div>
</details>
</section>

## php.ini

Linux and macOS packages and tarballs do not contain `php.ini`, and Rapira does not create one. Without this file, PHP uses its built-in defaults. Rapira changes two of them: it sets `display_errors=0` and `log_errors=1`. A value in `php.ini` overrides these two settings. See [Logging](/docs/logging). Set `PHPRC` to a file or search directory:

```bash
PHPRC=/etc/rapira/php.ini rapira serve /etc/rapira/rapira.toml
```

On PHP 8.4, OPcache is a separate `opcache.so` file in `lib/rapira`. PHP does not load this file automatically. Add its absolute path to `php.ini`:

```ini
; deb or RPM package
zend_extension=/usr/lib/rapira/opcache.so
; tarball in /opt/rapira
;zend_extension=/opt/rapira/lib/rapira/opcache.so
```

On PHP 8.5 and PHP 8.6, OPcache is part of `libphp`. This line is not necessary.

A packed executable ignores host `php.ini` files and `PHP_INI_SCAN_DIR` unless `PHPRC` is set and non-empty. Pass `--php-ini` to `rapira pack` to embed an application `php.ini`. See [Packing an application](/docs/packing#php-ini-opcache).

<section class="faq-section">
<details class="faq-item">
<summary>Where does PHP look for <code>php.ini</code> on its own?</summary>
<div class="faq-answer">

PHP first checks `PHPRC`. Then it checks the default path set during the PHP build. On [static Linux binaries](#static-linux), that default path is `/etc/rapira/php` and `/etc/rapira/php/conf.d`. On dynamic builds, the build path usually does not exist on the target system. Rapira does not read `php.ini` from the current directory.

</div>
</details>
<details class="faq-item">
<summary>Why is the file called <code>php.ini</code> and not <code>php-rapira.ini</code>?</summary>
<div class="faq-answer">

PHP first checks `php-<sapi-name>.ini` and then `php.ini`. The SAPI name is `fastcgi` on 8.4 and `rapira` on 8.5 and 8.6. A plain `php.ini` supports all versions.

</div>
</details>
</section>

## Distribution

GitHub Releases contains tarballs, packages, and checksum files. `ghcr.io/rapira-rs/rapira` contains container images. No apt or yum repository is available yet. To update a package, download and install the new version. The package manager replaces the installed version.

To update a tarball, extract the new directory next to the old directory. Then change the symbolic link. Keep the previous directory if you must restore it.

Each successful CI run on `main` uploads tarballs and a checksum file to the `nightly` prerelease on GitHub Releases. Release commits skip this upload. The prerelease does not contain `.deb` or `.rpm` packages. A nightly build is not a release. For nightly container tags, see [Docker](#docker). The [download page](/download) contains a link to the nightly builds.

The macOS build supports **Apple Silicon** and **macOS 26 or newer**. The minimum is the macOS major version of the GitHub `macos-latest` runner that builds the release. The build uses an ad hoc signature without a Developer ID or notarization. macOS can request confirmation before the first run. There is no Intel build.

## Windows {#windows}

[rapira-rs/rapira-windows](https://github.com/rapira-rs/rapira-windows) provides Windows builds for local development. Use Linux or macOS for production.

The x64 build supports Windows 10, Windows 11, and Windows Server. The ARM64 build supports Windows 11. Install the [Microsoft Visual C++ Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist) for your architecture.

Run this command in Windows PowerShell 5.1 or PowerShell 7:

```powershell
irm https://rapira.rs/install.ps1 | iex
```

The installer selects your architecture and downloads the latest stable release with PHP 8.5. It verifies the SHA256 checksum. It installs the complete bundle in `%LOCALAPPDATA%\Programs\Rapira` and adds that directory to your user and current PowerShell `PATH`. It refuses an existing destination. Rapira installation does not require administrator access.

Run Rapira from any directory:

```powershell
rapira serve C:\app\rapira.toml
```

For PHP 8.4, another install directory, configuration, and extensions, see the [Windows README](https://github.com/rapira-rs/rapira-windows/blob/main/README.md).

You can also download a ZIP from [Windows releases](https://github.com/rapira-rs/rapira-windows/releases). Verify it with the matching `rapira-v<VERSION>-windows-<x86_64|arm64>-SHA256SUMS.txt` file. Extract the complete ZIP into one directory. Keep `rapira.exe`, the matching ZTS PHP runtime, extension DLLs, and `php.ini` together. Run `.\rapira.exe` from that directory.

[Quickstart](/docs/intro/quickstart) explains how to serve the first request after you install the binary.
