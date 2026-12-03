#!/usr/bin/env python3
"""Fetch Rapira release binaries, SHA-256 checksums, and repository stars into data/releases.json."""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

REPOS = ("rapira-rs/rapira", "rapira-rs/rapira-windows")
TIMEOUT_SECS = 15

ARCHIVE_RE = re.compile(
    r"^rapira-v[\d.]+(?:-nightly\.[0-9a-f]+)?-php([\d.]+)-(linux|macos|windows)-(x86_64|aarch64|arm64)\.(tar\.gz|zip)$"
)
STATIC_ARCHIVE_RE = re.compile(
    r"^rapira-v[\d.]+(?:-nightly\.[0-9a-f]+)?-php([\d.]+)-linux-(x86_64|aarch64)-static\.tar\.gz$"
)
DEB_RE = re.compile(r"^rapira-php([\d.]+)_[\d.]+-\d+_(amd64|arm64)\.deb$")
RPM_RE = re.compile(r"^rapira-php([\d.]+)-[\d.]+-\d+\.(x86_64|aarch64)\.rpm$")
VERSION_RE = re.compile(r"^rapira-v([^-]+(?:-nightly\.[0-9a-f]+)?)-php")
SHA_LINE_RE = re.compile(r"^([0-9a-f]{64})\s+\*?(.+)$", re.IGNORECASE)


def api_headers() -> dict[str, str]:
    headers = {
        "User-Agent": "rapira-docs-build",
        "Accept": "application/vnd.github+json",
    }
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def fetch_json(url: str) -> dict | None:
    req = urllib.request.Request(url, headers=api_headers())
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECS) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"warning: failed to fetch {url}: {exc}", file=sys.stderr)
        return None


def fetch_text(url: str) -> str | None:
    req = urllib.request.Request(url, headers={"User-Agent": "rapira-docs-build"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECS) as resp:
            return resp.read().decode("utf-8", errors="replace")
    except (urllib.error.URLError, TimeoutError) as exc:
        print(f"warning: failed to fetch {url}: {exc}", file=sys.stderr)
        return None


def parse_asset(name: str) -> dict[str, str] | None:
    m = ARCHIVE_RE.match(name)
    if m:
        arch = "aarch64" if m.group(3) == "arm64" else m.group(3)
        return {"php": m.group(1), "os": m.group(2), "arch": arch, "format": m.group(4)}
    m = STATIC_ARCHIVE_RE.match(name)
    if m:
        return {"php": m.group(1), "os": "linux", "arch": m.group(2), "format": "static.tar.gz"}
    m = DEB_RE.match(name)
    if m:
        arch = "x86_64" if m.group(2) == "amd64" else "aarch64"
        return {"php": m.group(1), "os": "linux", "arch": arch, "format": "deb"}
    m = RPM_RE.match(name)
    if m:
        return {"php": m.group(1), "os": "linux", "arch": m.group(2), "format": "rpm"}
    return None


def fetch_release_builds(repo: str, tag: str | None) -> list[dict]:
    suffix = f"tags/{tag}" if tag else "latest"
    release = fetch_json(f"https://api.github.com/repos/{repo}/releases/{suffix}")
    if not release:
        return []

    assets = release.get("assets") or []
    tag_version = str(release.get("tag_name") or "").lstrip("v")

    sums: dict[str, str] = {}
    sum_urls = [
        a["browser_download_url"]
        for a in assets
        if str(a.get("name", "")).endswith("SHA256SUMS.txt")
        and a.get("browser_download_url")
    ]
    for url in sum_urls:
        text = fetch_text(url)
        if not text:
            continue
        for line in text.splitlines():
            m = SHA_LINE_RE.match(line.strip())
            if m:
                sums[m.group(2).strip()] = m.group(1).lower()

    builds: list[dict] = []
    for asset in assets:
        name = str(asset.get("name") or "")
        parsed = parse_asset(name)
        if not parsed:
            continue
        vm = VERSION_RE.match(name)
        version = vm.group(1) if vm else tag_version
        builds.append(
            {
                "version": version,
                "os": parsed["os"],
                "arch": parsed["arch"],
                "php": parsed["php"],
                "format": parsed["format"],
                "name": name,
                "url": asset.get("browser_download_url", ""),
                "size": int(asset.get("size") or 0),
                "sha256": sums.get(name, ""),
            }
        )
    return builds


def fetch_stars() -> int | None:
    repo = fetch_json("https://api.github.com/repos/rapira-rs/rapira")
    if not repo:
        return None
    count = repo.get("stargazers_count")
    return int(count) if isinstance(count, int) else None


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    out_path = root / "data" / "releases.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    tasks = [(repo, tag) for repo in REPOS for tag in (None, "nightly")]
    builds: list[dict] = []
    nightly: list[dict] = []

    with ThreadPoolExecutor(max_workers=5) as pool:
        release_futs = [(tag, pool.submit(fetch_release_builds, repo, tag)) for repo, tag in tasks]
        stars_fut = pool.submit(fetch_stars)

        for tag, fut in release_futs:
            items = fut.result()
            if tag == "nightly":
                nightly.extend(items)
            else:
                builds.extend(items)

        stars = stars_fut.result()

    payload = {
        "builds": builds,
        "nightly": nightly,
        "stars": stars,
    }
    out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out_path.relative_to(root)}: {len(builds)} release builds, {len(nightly)} nightly builds, stars={stars}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
