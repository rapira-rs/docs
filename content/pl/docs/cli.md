---
title: Wiersz poleceń
description: "Polecenia rapira serve i rapira pack, opcja --extract-dir, ścieżki względne, sygnały zatrzymania i kody wyjścia."
---

Rapira to jeden plik binarny z dwoma podpoleceniami:

```bash
rapira serve <CONFIG>
rapira pack <APP_DIR> -o <PATH>
```

Polecenie `serve` uruchamia PHP, przygotowuje wtyczki i obsługuje żądania na pierwszym planie. `CONFIG` to ścieżka do pliku konfiguracyjnego i jest wymagana. Dowolna nazwa pliku działa, a ta dokumentacja używa `rapira.toml`.

Polecenie `pack` osadza katalog aplikacji PHP wraz z jego plikiem `rapira.toml` w samodzielnym pliku wykonywalnym. Uruchomienie spakowanego pliku wykonywalnego bez argumentów serwuje osadzoną paczkę z VFS `/app` w pamięci albo z dysku, gdy przekażesz `--extract-dir <DIR>` lub ustawisz `RAPIRA_EXTRACT_DIR`. Wszystkie opcje `pack` i reguły VFS opisuje strona [Pakowanie aplikacji](/pl/docs/packing).

Uruchom niespakowany plik binarny `rapira` bez argumentów, aby wyświetlić pomoc. Uruchom `rapira serve --help` lub `rapira pack --help`, aby wyświetlić pomoc polecenia. Uruchom `rapira --version`, aby wyświetlić zainstalowaną wersję.

Plik konfiguracyjny zawiera wszystkie ustawienia serwera. Wartość w pliku zastępuje wbudowaną wartość domyślną. `RUST_LOG` i `NO_COLOR` zmieniają tylko wyjście stderr. Wszystkie klucze i formaty adresu `listen` opisuje [Konfiguracja](/pl/docs/configuration).

## Ścieżki względne

Ścieżka względna w pliku konfiguracyjnym używa katalogu pliku konfiguracyjnego jako podstawy. Dotyczy to `http.pool.entrypoint`, `grpc.pool.entrypoint`, względnych ścieżek nasłuchu `unix:` i wszystkich pozostałych kluczy ze ścieżkami. Na przykład `entrypoint = "public/index.php"` w `/etc/rapira/rapira.toml` wskazuje `/etc/rapira/public/index.php`. Bieżący katalog nie wpływa na te ścieżki. Listę kluczy ze ścieżkami zawiera sekcja [Ścieżki względne](/pl/docs/configuration#relative-paths).

## Przykład

Ten plik `rapira.toml` obsługuje HTTP w trybie Dispatcher, który jest trybem domyślnym:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "app/dispatcher.php"
```

Aby wybrać inny tryb, ustaw `mode = "worker"` albo `mode = "classic"` w `[http.pool]`. Tryby opisuje strona [Tryby wykonania](/pl/docs/execution-modes).

Uruchom serwer, podając ścieżkę do pliku:

```bash
rapira serve rapira.toml
rapira serve /etc/rapira/rapira.toml
```

Serwer nasłuchuje na `127.0.0.1:8000`. Wyślij żądanie tym poleceniem:

```bash
curl http://127.0.0.1:8000/
```

Skrypty wejściowe dla trybów Classic i Worker znajdziesz w [Szybkim starcie](/pl/docs/intro/quickstart). Skrypt wejściowy dla trybu Dispatcher weź z pliku `dispatcher-sync.php` w katalogu [`examples/`](https://github.com/rapira-rs/rapira/tree/main/examples) w repozytorium. Przewodnik programowania opisuje strona [Tryb Dispatcher](/pl/docs/dispatcher).

## Zatrzymywanie serwera

Pierwszy sygnał `SIGTERM`, `SIGINT` lub `SIGQUIT` rozpoczyna kontrolowane zatrzymanie. Rapira zamyka nasłuchy, obsługuje otwarte połączenia do końca w ramach `[server].stop_timeout_secs`, zamyka PHP i kończy działanie. Naciśnięcie `Ctrl-C` w terminalu wysyła `SIGINT` i wykonuje to samo kontrolowane zatrzymanie.

Drugi sygnał `SIGTERM` lub `SIGINT` podczas zamykania połączeń wymusza natychmiastowe wyjście z kodem `130`. Pełną tabelę sygnałów zawiera [Model procesów](/pl/docs/process-model).

## Kody wyjścia {#exit-codes}

| Kod | Znaczenie |
| --- | --- |
| `0` | Serwer zatrzymał się czysto. `--help`, `--version` i niespakowany plik binarny `rapira` bez argumentów także kończą się kodem `0`. |
| `1` | Błąd uruchomienia lub działania, na przykład nieprawidłowa konfiguracja, nieczytelny plik, błąd powiązania adresu, błąd konfiguracji PHP lub `SIGRTMAX`, awaria nasłuchu, nieprawidłowe użycie `--extract-dir` albo uruchomienie paczki VFS w pamięci na PHP 8.4 bez `--extract-dir`. Błąd jest na stderr. |
| `2` | Wiersz poleceń jest nieprawidłowy, na przykład zawiera nieznaną opcję albo brakuje `CONFIG`. |
| `70` | Rezydentny worker osiągnął `max_boot_failures`, zanim jego pula obsłużyła jednostkę. |
| `101` | Wątek workera PHP wywołał panikę. |
| `124` | Wszystkie workery w jednej puli pozostały zablokowane po 5-sekundowym okresie dodatkowym watchdog po przekroczeniu `request_terminate_timeout_secs`. |
| `130` | Drugi sygnał `SIGTERM` lub `SIGINT` dotarł podczas zatrzymywania i wymusił wyjście. |

<section class="faq-section">
<details class="faq-item">
<summary>Czy mogę ustawić tryb albo adres nasłuchu w wierszu poleceń?</summary>
<div class="faq-answer">

Nie. `rapira serve` przyjmuje tylko plik konfiguracyjny. Ustaw `workers`, `mode` i `entrypoint` w `[http.pool]`. Ustaw `listen` w `[http]`.

</div>
</details>
</section>
