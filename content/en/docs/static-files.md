---
title: Static files
description: "Serving files before a request reaches PHP, including [http.static] keys, middleware rules, and the shared in-memory file cache."
---

The static file middleware serves matching `GET` and `HEAD` files directly from a directory before PHP runs. Every other request passes to PHP unchanged.

## Enabling the middleware

Add `"static"` to `http.middleware` and define `[http.static]`:

```toml
[http]
middleware = ["static"]

[http.static]
root = "public"     # Required. Relative paths use this file's directory.
forbid = [".php"]   # Optional. Replaces the default list.
```

`middleware` runs outermost-first (`"static"` and `"compress"` are built-in). `root` has no default and resolves relative paths against the `rapira.toml` directory. `forbid` defaults to `[".php"]`, and an explicit list replaces the default (for example, `forbid = [".php", ".env"]`).

> [!CAUTION]
> Setting `forbid = []` allows serving every file under `root`, including PHP source files. Never set `forbid = []` on a public web root.

Each `forbid` entry must start with `.`, contain at least two characters, and contain no `/` or whitespace. Invalid entries fail startup. See [Configuration](/docs/configuration).

## Startup validation

At startup, Rapira verifies that `root` exists, is a directory, and grants search permission to the server account (or exists inside `/app` in VFS mode). A `"static"` entry in `http.middleware` requires `[http.static]`, and `[http.static]` requires `"static"` in `http.middleware`. Rapira rejects duplicate or unknown middleware names.

## Serving rules

The middleware evaluates only `GET` and `HEAD` requests and passes all other methods to PHP. These path rules apply:

- Any segment starting with `.` goes to PHP, so `/.env`, `/.git/config`, and `/../outside.txt` never serve static files.
- `forbid` checks the percent-decoded path using ASCII case-insensitive matching (`/index.php`, `/index%2Ephp`, and `/Upper.PHP` all go to PHP). On Windows, the middleware also strips trailing dots and spaces when checking `forbid`, and rejects `\`, `:`, and `~<digit>` segments.
- Paths whose percent-encoding is not valid UTF-8 (such as `/%FF.css`) go to PHP.
- Directory URLs go to PHP because PHP owns routing; the middleware never serves `index.html`.
- Missing files, permission errors, and invalid file names (too long or containing NUL) go to PHP.
- Symbolic links whose canonical target escapes `root`, traverses a dot-prefixed segment, or matches a `forbid` suffix pass to PHP. This applies on host disk and `/app` VFS.
- Any other read error returns `500` without calling PHP and logs on the `http` target.

Requests that fall through reach PHP unchanged. See [HTTP requests and responses](/docs/http).

## Response headers

A static file response sets these headers (a middleware `500` response omits them):

- **`Content-Type`:** Derived from the file extension, defaulting to `application/octet-stream`.
- **`ETag` and `Last-Modified`:** Derived from modification time and length (`ETag`), omitted if modification time is absent or outside years 1970 through 9999.
- **Conditional requests:** Matching `If-None-Match` (or `If-Modified-Since` when `If-None-Match` is absent) returns `304 Not Modified` with `ETag`, `Last-Modified`, and no body. Failed `If-Match` or `If-Unmodified-Since` returns `412 Precondition Failed`.
- **Byte ranges:** Sets `Accept-Ranges: bytes`. Valid single-range requests return `206 Partial Content` with `Content-Range`. Invalid or unsatisfiable single ranges return `416 Range Not Satisfiable` without invoking PHP. For multi-range requests, Rapira ignores `Range` and returns `200 OK` with the complete file.

The middleware does not set `Cache-Control`; configure it at your reverse proxy if needed.

## The file cache

All HTTP I/O shards share one fixed in-memory file cache:

- Entry TTL: `1` second.
- Maximum cached file size: `256` KiB (larger files stream from disk on each request).
- Total cache capacity: `16` MiB.

After one second, the next request runs `stat` to check device ID, inode, modification time, and length. If they match, Rapira keeps the cached bytes; otherwise it reloads the file. Deleted files stop serving within one second. When full, the cache evicts expired entries first and skips caching new files if still full. Restarting Rapira clears the cache; a reload keeps it.

Store `root` on local storage. Because `stat` and `open` run on the connection's I/O shard thread, slow storage delays other connections on that shard.

When `http.static.root` points under `/app` in VFS mode, the middleware serves immutable VFS bytes directly from memory. It bypasses the disk file cache, so the 1-second TTL, 256 KiB cap, 16 MiB cap, and local-storage rule do not apply. See [In-memory `/app` VFS](/docs/packing#vfs).

<section class="faq-section">
<details class="faq-item">
<summary>Why did the cache not detect my changed file?</summary>
<div class="faq-answer">

The cache compares device number, inode number, modification time, and file length. It misses an in-place edit that preserves modification time and length. Because `ETag` uses only modification time and length, revalidating clients keep their copy after a rename with matching metadata. Permission-only changes also keep the cached entry. Delete the file, update its modification time, or restart Rapira to evict the entry.

</div>
</details>
</section>
