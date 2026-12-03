---
title: Packing an application
description: Pack a PHP application into a standalone Rapira executable and run it from the in-memory /app VFS or an extract directory.
---

The `rapira pack` command embeds a PHP application directory and its `rapira.toml` into a copy of the `rapira` executable. Run the packed executable with no arguments to serve the application directly from an in-memory `/app` virtual filesystem (VFS), without extracting files to disk.

When an environment needs files on disk or runs PHP 8.4, pass `--extract-dir` or set `RAPIRA_EXTRACT_DIR` to extract the bundle once and run from disk.

## Create a packed executable

Pack an application directory that contains `rapira.toml` and your PHP files:

```bash
rapira pack . -o dist/my-app
```

Run the resulting executable with no arguments:

```bash
./dist/my-app
```

`rapira pack` accepts these arguments and options:

| Option | Default | Meaning |
| --- | --- | --- |
| `APP_DIR` | required | Directory that contains the PHP application and `rapira.toml`. |
| `-o, --output <PATH>` | required | Output path of the packed executable. Rapira writes atomically and sets mode `0755`. |
| `--base <BINARY>` | running `rapira` | Clean `rapira` executable to embed the bundle into. |
| `--config <REL>` | `rapira.toml` | Path to `rapira.toml` relative to `APP_DIR`. |
| `--php-ini <REL>` | unset | Optional `php.ini` path relative to `APP_DIR`. |
| `--level <1..=22>` | `3` | Zstd compression level for the embedded payload. |

Rapira validates `rapira.toml` before writing the binary and requires an `[http]` or `[grpc]` table. If `--php-ini` is set, the file must exist as a regular file inside `APP_DIR`.

If `--output` lies inside `APP_DIR`, Rapira skips the output file automatically so the binary does not pack itself. Rapira refuses to repack an already-packed executable; pass `--base` with a clean `rapira` binary when you run `pack` from a packed executable.

## Supported targets and bundle limits

`rapira pack` supports **64-bit ELF** executables on Linux and **64-bit little-endian Mach-O** executables on macOS. Windows PE executables are not supported.

On macOS, Rapira places the bundle inside `__LINKEDIT` before `LC_CODE_SIGNATURE`. It writes an ad-hoc SHA-256 code signature so the binary runs without an extra signing step. Rapira keeps `LC_SYMTAB` aligned with the signature boundary so `codesign --force` preserves the embedded bundle.

The bundle format applies these rules and limits:

- **Maximum manifest size**: 64 MiB.
- **Maximum uncompressed payload**: 1 GiB.
- **Integrity check**: Rapira verifies the uncompressed payload length and SHA-256 digest when it decodes the bundle.
- **Paths and metadata**: All file paths and symbolic link targets must be valid UTF-8. Rapira preserves file modification times and permission bits (`0777`).
- **Symbolic links**: Relative symbolic links that stay inside `APP_DIR` are supported (maximum link depth 40). Absolute symbolic links and links that escape `APP_DIR` fail during `pack` and during decode.
- **Special files**: FIFOs, sockets, and device nodes are rejected.

## In-memory `/app` VFS {#vfs}

When you run a packed executable without `--extract-dir` or `RAPIRA_EXTRACT_DIR`, Rapira mounts the bundle in memory at `/app` and boots `/app/<config>`. Both `/app/...` and `file:///app/...` paths resolve inside the VFS.

> [!NOTE]
> In-memory VFS requires **PHP 8.5 or later**. On PHP 8.4, running a packed executable without `--extract-dir` or `RAPIRA_EXTRACT_DIR` exits with code `1`.

Paths outside `/app` and non-`file` stream schemes (such as `php://`, `phar://`, and `http://`) pass through to PHP and the host filesystem without changes.

### Read-only filesystem

The `/app` VFS is strictly read-only. VFS stat strips write permission bits (`mode & 0555`), and `is_writable()`, `is_writeable()`, and `SplFileInfo::isWritable()` return `false` for paths inside `/app`.

These write, metadata, and link operations fail with `EROFS` (`Read-only file system`) when they target `/app`:

- Opening a file with a write mode (`w`, `a`, `x`, `c`, or `+`) or calling `file_put_contents()`.
- `unlink()`, `mkdir()`, `rmdir()`, and `rename()` when either source or destination is inside `/app`.
- `touch()`, `chmod()`, `chown()`, `lchown()`, `chgrp()`, and `lchgrp()`.
- `symlink()` when the link destination is inside `/app` (creating a host symbolic link that points to `/app/...` is permitted).
- `link()` when either target or link is inside `/app`.

Write runtime files such as logs, sessions, caches, and uploads to a writable host directory (for example `/tmp`) or to external storage.

### Working directory, `include_path`, and `open_basedir`

Each worker starts with a thread-local VFS working directory set to the directory of its `/app` entry script. `getcwd()` returns the virtual path under `/app`, and `chdir()` switches between `/app` directories and host directories.

`include`, `require`, `include_once`, `require_once`, and `fopen()` with `use_include_path` resolve relative paths against the VFS working directory without leaking `.` to the host process directory. Explicit host directories in `include_path` still resolve on the host filesystem.

PHP `open_basedir` restrictions apply to VFS file opens, `stat` builtins, `copy()`, `linkinfo()`, directory reads, `glob()`, `glob://`, `GlobIterator`, `realpath()`, `readlink()`, `chdir()`, `SplFileInfo`, and `SplFileObject`.

### Supported PHP APIs and subprocesses

The VFS hooks cover plain-file streams (`fopen`, `file_get_contents`, `parse_ini_file`, `fseek`, `feof`, and shared `flock` with `LOCK_SH` or `LOCK_UN`). They also support `stat` functions, `copy`, `linkinfo`, `realpath`, `readlink`, `SplFileInfo`, `SplFileObject`, and directory iteration (`opendir`, `scandir`, `DirectoryIterator`, `FilesystemIterator`, `RecursiveDirectoryIterator`). Pattern matching supports `glob()`, `glob://`, and `GlobIterator` with `GLOB_MARK`, `GLOB_NOSORT`, `GLOB_NOCHECK`, `GLOB_NOESCAPE`, `GLOB_BRACE`, and `GLOB_ONLYDIR`. Exclusive `flock(..., LOCK_EX)` fails with `EROFS` on VFS streams.

The `/app` VFS exists only inside Rapira and PHP. Subprocesses started with `proc_open()`, `exec()`, or native extensions do not see `/app`; they see only the host filesystem and inherit the host process working directory.

## Configuration, static files, and `sendFile()`

Relative paths in an embedded `rapira.toml` resolve against the directory of `/app/<config>`. These keys read directly from the `/app` VFS:

- `http.pool.entrypoint` and `grpc.pool.entrypoint`
- `http.static.root`
- `http.sendfile.root`
- `grpc.descriptor_set` (when set to a file path instead of an HTTP(S) URL)
- `grpc.auth.tokens_file`

These settings always use the host filesystem and must point to writable host paths:

- `http.uploads.dir` (defaults to the host temporary directory)
- `server.pidfile`
- `unix:` listener sockets in `[http]`, `[grpc]`, and `[observability]`

When `http.static.root` points under `/app`, the [static file middleware](/docs/static-files) serves immutable VFS bytes directly from memory without disk syscalls or the disk file cache limits (1 second TTL, 256 KiB per-file limit, 16 MiB total limit).

In Dispatcher mode, [`Exchange::sendFile()`](/docs/dispatcher#send-a-file) resolves `/app` roots and relative paths against the VFS working directory and streams bytes directly from VFS memory. VFS roots and host roots stay strictly isolated: a `/app` root rejects host paths, and a host root rejects `/app` paths.

## `php.ini` and OPcache {#php-ini-opcache}

When `PHPRC` is unset or empty, a packed executable ignores host `php.ini` files and `PHP_INI_SCAN_DIR`:

- If you passed `--php-ini <REL>`, Rapira loads that embedded file (inline in VFS mode, or from the extracted file in `--extract-dir` mode).
- If you omitted `--php-ini`, PHP uses its built-in defaults (plus Rapira's `display_errors=0` and `log_errors=1` defaults).

When `PHPRC` is set and non-empty, host `PHPRC` and `PHP_INI_SCAN_DIR` override the embedded `php.ini`.

In VFS mode, Rapira configures OPcache automatically before OPcache initializes:

- Sets `opcache.validate_timestamps = 0`, `opcache.validate_permission = 0`, `opcache.file_update_protection = 0`, and `opcache.revalidate_path = 1` globally.
- Installs all VFS function, `glob://`, and SPL hooks before `opcache.preload` runs, so preload scripts inside `/app` work.
- Mixes the bundle manifest SHA-256 digest into `zend_system_id`, so `opcache.file_cache` entries never collide across different packed bundle versions.

> [!NOTE]
> Running more than one worker across all pools with OPcache enabled requires PHP 8.4.29, 8.5.14, or 8.6.1 or later. PHP 8.5 and PHP 8.6 enable OPcache by default. On an older patch release (such as PHP 8.6.0), startup fails unless you set total workers to `1` or set `opcache.enable = 0` in `--php-ini` or via `PHPRC`.

Because the `/app` VFS is immutable in memory, a reload (`SIGUSR2` or `SIGHUP`) recycles apps and resets OPcache memory but keeps the same bundle. Replace and restart the packed executable to deploy new application code.

## Extract to disk with `--extract-dir` {#extract-dir}

To run a packed executable from disk instead of the in-memory VFS, pass `--extract-dir <DIR>` or set `RAPIRA_EXTRACT_DIR`:

```bash
./my-app --extract-dir /var/cache/my-app
```

```bash
RAPIRA_EXTRACT_DIR=/var/cache/my-app ./my-app
```

`--extract-dir` takes precedence over `RAPIRA_EXTRACT_DIR`. Empty `RAPIRA_EXTRACT_DIR` values are ignored.

Rapira extracts the bundle atomically into `<DIR>/<first-16-hex-of-manifest-sha256>/`. If that directory already contains the bundle's `rapira.toml`, Rapira reuses it without rewriting files. A new bundle version gets a different hash directory.

`--extract-dir` works on PHP 8.4, PHP 8.5, and PHP 8.6. It applies only when running a packed executable without a subcommand; passing `--extract-dir` with `serve`, `pack`, or an unpacked binary exits with code `1`.

## Running a packed binary in a container

Pack the application in a builder stage and copy only the packed binary into a [Distroless image](/docs/intro/installation#distroless). The final image needs no `/app` directory:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6 AS builder
WORKDIR /src
COPY . /src
# Install Composer dependencies and warm framework caches here.
RUN rapira pack /src -o /usr/local/bin/my-app

FROM ghcr.io/rapira-rs/rapira:php8.6-distroless
COPY --from=builder /usr/local/bin/my-app /usr/local/bin/my-app
ENTRYPOINT ["/usr/local/bin/my-app"]
CMD []
```

Run the container with `--init`, a read-only root filesystem, and a writable `/tmp` mount:

```bash
docker run --init --read-only --tmpfs /tmp:rw,mode=1777 -p 8000:8000 my-app
```

For frameworks such as [Laravel](/docs/frameworks/laravel) and [Symfony](/docs/frameworks/symfony), pre-warm configuration, route, and template caches before `rapira pack`. Send application logs to `stderr`. Configure runtime caches, sessions, and queues to use `/tmp` or external stores.

<section class="faq-section">
<details class="faq-item">
<summary>Can a packed executable still run <code>serve</code> or <code>pack</code>?</summary>
<div class="faq-answer">

Yes. Running `./my-app serve /path/to/rapira.toml` ignores the embedded bundle and serves that external configuration file. Running `./my-app pack` requires `--base <CLEAN_BIN>` because Rapira refuses to repack an already-packed executable.

</div>
</details>
<details class="faq-item">
<summary>Does <code>rapira pack</code> bundle <code>libphp.so</code>?</summary>
<div class="faq-answer">

`rapira pack` embeds your application directory into the base `rapira` executable. It does not bundle external shared libraries. Use a [static Linux release binary](/docs/intro/installation/#static-linux) with `--base` to create one self-contained file with PHP and your application embedded. If the base `rapira` binary links dynamically to `libphp.so`, keep the matching `libphp.so` on the host or use the matching `ghcr.io/rapira-rs/rapira` container image.

</div>
</details>
</section>
