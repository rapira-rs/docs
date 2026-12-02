# Rapira documentation

This repository contains the [Rapira](https://github.com/rapira-rs/rapira) documentation site. The site uses [Hugo](https://gohugo.io/) and [Pagefind](https://pagefind.app/).

## Local development

Install Hugo Extended (`v0.171.0` or newer) and `pagefind_extended`.

```bash
python3 scripts/fetch-releases.py   # Fetch GitHub releases and star count into data/releases.json.
hugo server                         # Start the local development server with live reload.
hugo --gc --minify                  # Build the static site into public/.
pagefind_extended --site public     # Build multilingual search indexes in public/pagefind/.
```

## Structure

```text
hugo.toml             # Site config: locales, Chroma highlighting, RSS, mounts
content/
├── en/               # English pages, docs, and blog (served at /)
├── ru/               # Russian locale (served at /ru/)
├── es/               # Spanish locale (served at /es/)
├── zh/               # Chinese locale (served at /zh/)
└── pl/               # Polish locale (served at /pl/)
data/                 # Shared sidebar order, team, home, and download data
i18n/                 # Translated UI and navigation labels
layouts/              # Hugo templates, render hooks, and shortcodes
assets/               # CSS (fonts, 10 themes, layout) and vanilla JS
static/               # Static files, self-hosted fonts, and blog images
scripts/              # GitHub release metadata fetcher
```

## Deployment

The `.github/workflows/deploy.yml` workflow builds each push to `main` and deploys `public/` to GitHub Pages. Set the Pages source to **GitHub Actions** in Settings -> Pages -> Build and deployment -> Source.
