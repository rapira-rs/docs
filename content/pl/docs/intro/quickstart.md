---
title: Szybki start
description: Uruchom aplikację PHP w trybach Classic i Worker. Zapisz ustawienia w rapira.toml.
---

Ten przewodnik uruchamia skrypt PHP w trybie Classic, a następnie przekształca go do trybu Worker. Przed rozpoczęciem zainstaluj [Rapirę](/pl/docs/intro/installation).

## Tryb Classic

Tryb Classic uruchamia dowolną istniejącą aplikację PHP bez zmian w kodzie. Rapira wykonuje skrypt wejściowy od nowa dla każdego żądania, jak php-fpm.

Utwórz `public/index.php`:

```php
<?php
header('Content-Type: text/plain');
echo "Hello, " . ($_GET['name'] ?? 'anonymous') . "!\n";
echo "Method: {$_SERVER['REQUEST_METHOD']}\n";
```

Utwórz `rapira.toml` obok `public/`. Ustaw `mode` na `"classic"` i wskaż skrypt wejściowy w `entrypoint`:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "public/index.php"
mode = "classic"
```

Uruchom serwer:

```sh
rapira serve rapira.toml
```

Rapira nasłuchuje pod adresem `127.0.0.1:8000`. Wyślij żądanie z innego terminala:

{{< code-group >}}
{{< code-tab label="Linux / macOS" >}}
```bash
curl 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< code-tab label="Windows" >}}
```powershell
curl.exe 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< /code-group >}}

```text
Hello, world!
Method: GET
```

Wątki workerów pozostają aktywne między żądaniami z zainicjalizowanym interpreterem PHP w każdym wątku. Tryb Classic czyści stan żądania po każdym żądaniu, w tym zmienne, autoloader i obiekty frameworka.

## Tryb Worker

Tryb Worker inicjalizuje skrypt raz i obsługuje żądania w pętli. Rapira ponownie wypełnia zmienne superglobalne dla każdego żądania oraz utrzymuje działanie `echo` i `header()`. Zobacz [Tryby wykonania](/pl/docs/execution-modes).

Utwórz `worker.php` w katalogu głównym projektu:

```php
<?php

// Ta wartość pozostaje dostępna dla każdego żądania w tym workerze.
$handled = 0;

$handler = static function () use (&$handled): void {
    $handled++;
    header('Content-Type: text/plain');
    echo "Hello, " . ($_GET['name'] ?? 'anonymous') . "!\n";
    echo "this worker handled {$handled} request(s)\n";
};

while (\Rapira\handle_request($handler)) {
    gc_collect_cycles();
}
```

`\Rapira\handle_request()` czeka na żądanie, uruchamia handler i zwraca `true`. Zwraca `false`, gdy worker zatrzymuje się lub restartuje aplikację, co kończy pętlę. Wywołuj `\Rapira\handle_request()` wyłącznie z pętli najwyższego poziomu skryptu; wywołanie jej w innych trybach rzuca `Rapira\Exception\NotInWorkerModeError`.

Rapira dostarcza `\Rapira\handle_request()` przez wbudowany moduł PHP, więc ten przykład nie wymaga autoloadera. Aplikacje z zależnościami Composera muszą wczytać `vendor/autoload.php` przed pętlą.

Zatrzymaj serwer Classic skrótem `Ctrl-C`. Zaktualizuj `rapira.toml` na tryb Worker:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "worker.php"
mode = "worker"
```

Uruchom Rapirę ponownie:

```sh
rapira serve rapira.toml
```

Wyślij żądanie kilka razy:

{{< code-group >}}
{{< code-tab label="Linux / macOS" >}}
```bash
curl 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< code-tab label="Windows" >}}
```powershell
curl.exe 'http://127.0.0.1:8000/?name=world'
```
{{< /code-tab >}}
{{< /code-group >}}

Każdy wątek workera śledzi własny licznik podczas pobierania żądań z kolejki puli. Domyślnie Rapira dopasowuje liczbę workerów do dostępnych rdzeni CPU. Ustaw `workers = 1` w `[http.pool]`, aby uruchomić jednego workera. Zobacz [Model procesów](/pl/docs/process-model).

Obiekty utworzone przed pętlą `while` pozostają w pamięci do restartu aplikacji, w tym autoloader Composera, kontener, połączenia, trasy i szablony. W każdej iteracji resetuje się tylko stan żądania.

> [!WARNING]
> Resetuj stan żądania utrzymywany w pamięci, taki jak właściwości statyczne, zmienne globalne i otwarte transakcje. Zobacz [Tryb Worker](/pl/docs/worker).

Wywołaj `rapira_finish_request()`, aby opróżnić odpowiedź przed zakończeniem prac wykonywanych przez handler po wysłaniu odpowiedzi. Zobacz [Wczesne kończenie odpowiedzi](/pl/docs/http#finishing-the-response-early).

## Plik konfiguracyjny

`rapira serve` przyjmuje wyłącznie ścieżkę do pliku konfiguracyjnego. Rapira odrzuca nieznane klucze przy starcie. Zobacz [Konfiguracja](/pl/docs/configuration) oraz [Wiersz poleceń](/pl/docs/cli).

> [!NOTE]
> Względne ścieżki `http.pool.entrypoint` rozwiązują się względem katalogu zawierającego `rapira.toml`, a nie bieżącego katalogu roboczego.

## Zatrzymywanie serwera

Naciśnij `Ctrl-C`, aby czysto zatrzymać serwer. Na Linuksie i macOS pierwszy sygnał `SIGINT` lub `SIGTERM` (a na Windowsie `Ctrl-C` lub `Ctrl-Break`) zamyka nasłuchy, wygasza otwarte połączenia i zatrzymuje PHP. Drugie naciśnięcie `Ctrl-C` wymusza natychmiastowe wyjście z kodem `130`. Zobacz [Sygnały](/pl/docs/process-model#signals).

## Co dalej

- [Tryb Worker](/pl/docs/worker): kontrakt trwałej pętli, czyszczenie stanu i recykling aplikacji.
- [Tryb Dispatcher](/pl/docs/dispatcher): strumieniowanie odpowiedzi, przesyłanie plików i `sendFile()`.
- [Frameworki](/pl/docs/frameworks/): przewodniki integracji dla Symfony, Laravela i Yii3.
