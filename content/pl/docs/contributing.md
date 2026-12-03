---
title: "Współtworzenie dokumentacji"
description: "Jak edytować, tłumaczyć i budować stronę dokumentacji Rapiry."
---

Strona dokumentacji Rapiry korzysta z Hugo i Pagefind. Każda strona to statyczny plik HTML ze zwykłym CSS i minimalną ilością JavaScriptu.

## Struktura repozytorium

Pliki z treścią znajdują się w `content/`, w osobnym katalogu dla każdego języka: `en`, `ru`, `es`, `zh` i `pl`.

```text
content/en/docs/     # Dokumentacja angielska (źródłowa)
content/en/blog/     # Wpisy blogowe po angielsku
content/ru/          # Tłumaczenie rosyjskie
content/es/          # Tłumaczenie hiszpańskie
content/zh/          # Tłumaczenie chińskie
content/pl/          # Tłumaczenie polskie
data/nav.toml        # Wspólna kolejność paska bocznego
i18n/                # Przetłumaczone etykiety nawigacji i interfejsu
static/blog/         # Obrazy i okładki wpisów
```

Wersja angielska jest źródłowa. Wprowadzaj zmiany treści w wersji angielskiej oraz we wszystkich czterech tłumaczeniach. Nie tłumacz identyfikatorów, flag CLI, kluczy konfiguracji ani działającego kodu.

## Styl pisania

Dokumentację angielską pisz w ASD-STE100 Simplified Technical English. Używaj strony czynnej i krótkich zdań. Nie łam ręcznie wierszy wewnątrz akapitu i oddzielaj akapity jedną pustą linią.

## Funkcje Markdown

### Bloki wyróżnione

Używaj składni alertów GitHuba: `[!TIP]`, `[!NOTE]`, `[!WARNING]` i `[!CAUTION]`. Gdy blok potrzebuje tytułu, dodaj pogrubioną pierwszą linię.

> [!TIP]
> **Konkretny tytuł**
>
> Umieszczaj praktyczne wskazówki w bloku porady.

> [!NOTE]
> Używaj bloku informacji dla dodatkowego kontekstu.

> [!WARNING]
> Ostrzegaj przed zmianami niezgodnymi wstecz lub ryzykiem operacyjnym.

> [!CAUTION]
> Używaj tego bloku przy operacjach destrukcyjnych i zagrożeniach bezpieczeństwa.

### Ikony i odznaki nagłówków

Dodawaj atrybuty nagłówków Goldmark, aby wyróżniać ważne sekcje. Użyj `icon`, aby dodać wbudowaną ikonę SVG (`warning`, `package`, `layers`, `stream`, `bolt` lub `download`). Użyj `badge`, aby dodać baner sekcji i etykietę (`breaking`, `major` lub własny tekst).

```markdown
### Zmiany niezgodne wstecz {#example-breaking icon="warning" badge="breaking"}

### Nowe polecenie pakowania {#example-major icon="package" badge="major"}

#### Sprawdź to ustawienie {icon="warning"}
```

#### Przykładowe ostrzeżenie {icon="warning"}

#### Przykładowa główna funkcja {icon="package" badge="major"}

### Bloki kodu i zakładki

Używaj standardowych bloków kodu z nazwą języka. Hugo koloruje kod podczas budowania za pomocą klas CSS Chroma, więc każdy motyw strony automatycznie dopasowuje kolory składni.

```rust
fn main() {
    println!("Hello from Rapira");
}
```

Do alternatywnych poleceń jednego zadania używaj shortcode'ów `code-group` i `code-tab`:

{{< code-group >}}
{{< code-tab label="Linux" >}}
```bash
curl -fsSL https://rapira.rs/install.sh | sh
```
{{< /code-tab >}}
{{< code-tab label="macOS" >}}
```bash
brew install rapira-rs/tap/rapira
```
{{< /code-tab >}}
{{< /code-group >}}

### Diagramy

Używaj wbudowanych shortcode'ów SVG stylowanych zmiennymi CSS motywu, aby diagramy działały we wszystkich motywach bez bibliotek JS po stronie klienta.

{{< build-diagram write="Markdown" build="Hugo + Pagefind" site="Statyczna strona" rss="Kanał RSS" >}}

### Rozwijane pytania (FAQ)

Używaj `<details class="faq-item">` wewnątrz `<section class="faq-section">` dla dodatkowych pytań na końcu sekcji.

<section class="faq-section">
<details class="faq-item">
<summary>Czy budowanie strony wymaga Node.js?</summary>
<div class="faq-answer">

Nie. Stronę budują Hugo Extended, Pagefind oraz Python 3 do pobierania danych o wydaniach.

</div>
</details>
</section>

### Tabele

Używaj standardowych tabel GitHub Flavored Markdown.

| Funkcja | Narzędzie |
| --- | --- |
| Generowanie strony statycznej | Hugo Extended |
| Wyszukiwanie wielojęzyczne | Pagefind Extended |
| Kolorowanie składni | Klasy CSS Chroma |

## Dodawanie strony

1. Utwórz plik Markdown w `content/en/docs/` oraz w katalogu każdego tłumaczenia.
2. Dodaj wpis w `data/nav.toml` oraz przetłumaczoną etykietę w każdym pliku `i18n/<lang>.toml`.
3. Używaj czystych linków wewnętrznych, na przykład `/pl/docs/configuration/`. Uszkodzone linki wewnętrzne przerywają budowanie.

## Dodawanie wpisu na blog

Utwórz wpis angielski jako `content/en/blog/<slug>.md` i dodaj tłumaczenia w `ru`, `es`, `zh` oraz `pl`. Zapisuj obrazy w `static/blog/<slug>/`. Hugo generuje miniatury listy bloga automatycznie podczas budowania.

```yaml
---
title: "Tytuł wpisu"
date: 2026-01-01
description: "Krótki opis dla listy bloga i RSS."
author: Rapira Team
image: /blog/<slug>/preview.jpg
---
```

Opcjonalnie ustaw `imageDark`, jeśli okładka ma osobny wariant dla ciemnych motywów.

## Budowanie lokalne

Zainstaluj Hugo Extended (`v0.171.0` lub nowszy) oraz `pagefind_extended`.

```bash
python3 scripts/fetch-releases.py   # Pobierz dane wydań GitHub i liczbę gwiazdek do data/releases.json.
hugo server                         # Uruchom lokalny serwer deweloperski.
hugo --gc --minify                  # Zbuduj statyczną stronę w public/.
pagefind_extended --site public     # Wygeneruj indeksy wyszukiwania w public/pagefind/.
```
