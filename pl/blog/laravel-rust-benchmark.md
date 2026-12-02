---
title: "Laravel Rust kontra PHP: czy PHP jest wąskim gardłem?"
date: 2026-12-02
description: "Uruchomiliśmy benchmark Chirper dla Laravel Rust, Symfony i Laravel PHP na Rapira VFS, Swoole i FrankenPHP, aby oddzielić koszt frameworka od kosztu serwera."
author: Rapira Team
image: /blog/laravel-rust-benchmark/preview.jpg
---

# Laravel Rust kontra PHP: czy PHP jest wąskim gardłem?

Laravel opublikował [Laravel for Rust](https://laravel.com/blog/introducing-laravel-for-rust) wraz z [benchmarkiem Chirper](https://laravel.com/blog/laravel-rust-benchmark) na instancji 1 vCPU. W tym benchmarku Laravel Rust osiągnął `1,774 RPS`, natomiast Laravel PHP z Octane i FrankenPHP osiągnął `97 RPS`. Te liczby wyglądają jak 18-krotna różnica między Rustem a PHP.

Następnie repozytorium [`ihxnnxs/laravel-symfony-benchmarking`](https://github.com/ihxnnxs/laravel-symfony-benchmarking) ([artykuł](https://x.com/ihxnnxs/status/2127921376707166231)) dodało Symfony 8.2 ze skalarną hydracją Doctrine na Swoole i zrównało się z Laravel Rust na limicie skryptu wynoszącym `2,000 RPS`. Chcieliśmy sprawdzić, czy sam PHP jest wąskim gardłem i jak Rapira zachowuje się przy tym samym obciążeniu. Uruchomiliśmy wszystkich pięciu uczestników na jednym hoście i podnieśliśmy limit rampy do `5,000 RPS`, aby znaleźć punkt nasycenia każdego stosu.

## Środowisko testowe

Wszystkie pięć aplikacji korzystało z tego samego schematu MySQL 8.4 z 10 autorami i 200 wpisami chirps. Skrypt `k6` zachował rozkład ruchu z [`laravel/laravel-framework-benchmarking-2026`](https://github.com/laravel/laravel-framework-benchmarking-2026). Żądania dzieliły się na 50% najnowszej listy (`GET /api/v1/chirps`), 20% następnej strony, 10% poprzedniej strony oraz 20% szczegółów (`GET /api/v1/chirps/{id}`). Każda odpowiedź musiała przejść walidację schematu JSON, `Content-Encoding: gzip` oraz `Vary: Accept-Encoding`.

- **Host**: AMD Ryzen 9 9950X3D, Linux x86_64, Podman 6.2.0, `k6` 2.4.0 przypięty do rdzeni hosta od 16 do 23.
- **Kontenery**: po jednym uczestniku naraz z `--cpus=1 --memory=4g` w izolowanej sieci bridge, połączonym z `mysql:8.4` z `--cpus=1 --memory=4g`.
- **Profile**: `steady60` (50 RPS przez 60 s), `ramp2k` (od 1 do 2,000 RPS w 180 s) oraz `ramp5k` (od 1 do 5,000 RPS w 180 s dla uczestników osiągających 1,800 RPS w `ramp2k`).
- **Punktacja**: oryginalny [`score.py`](https://github.com/ihxnnxs/laravel-symfony-benchmarking/blob/2c9c17e177f68c537047ca7507f46085f375c507/symfony-swoole/score.py) wybiera najwyższe 10-sekundowe okno bez błędów dla ramp oraz najlepsze 10-sekundowe okno dla stałego obciążenia.

::: info Wersja testowa Rapira
Obaj uczestnicy na Rapira używali kompilacji rozwojowej z gałęzi `feat/app-vfs` (`217b0dd6`) połączonej z PHP `8.5.14-dev` ZTS (`pdo_mysql`, `mbstring`, OPcache). Polecenie `rapira pack` spakowało każdą aplikację w samodzielny plik binarny z VFS `/app` w pamięci, a obraz uruchomieniowy nie zawierał katalogu `/app`. Obaj uczestnicy na Rapira działali w [trybie dispatcher](/pl/docs/execution-modes) z wbudowaną kompresją gzip w Rust (`min_size = 1`, `gzip_level = 6`).
:::

| Uczestnik | Stos i ustawienia | Rozmiar obrazu |
| --- | --- | ---: |
| `rapira-symfony` | Symfony 8.2.0, Doctrine 3.8 (`scalar`), PHP 8.5.14-dev ZTS, JIT `64M`, 2 workery, `max_requests = 10000`, binarka VFS (`14.94 MiB`) | 192 MB |
| `swoole-symfony` | Symfony 8.2.0, Doctrine 3.8 (`scalar`), PHP 8.5 NTS, JIT `64M`, Swoole 6.2.6 (`base`), 2 workery, 1 reaktor, `max_requests = 10000` | 622 MB |
| `rapira-laravel` | Laravel 13.42.0, Octane 2.24.0, [`rapira/laravel`](/pl/docs/frameworks/laravel) 0.1.1, PHP 8.5.14-dev ZTS, bez JIT, 4 workery, `max_requests = 500`, binarka VFS (`18.09 MiB`) | 196 MB |
| `frankenphp-laravel` | Laravel 13.42.0, Octane 2.24.0, FrankenPHP, PHP 8.5, bez JIT, 4 workery, `max_requests = 500`, Caddy gzip | 691 MB |
| `caddy-laravel-rust` | `laravel-rust` 0.1.0, MySQL (`DB_MAX_CONNECTIONS=20`), thin LTO, proxy Caddy gzip | 169 MB |

Dopasowaliśmy liczbę workerów, `max_requests`, ustawienia kompresji oraz JIT między każdym uczestnikiem Rapira a jego odpowiednikiem. `rapira-symfony` odpowiadał `swoole-symfony`, a `rapira-laravel` odpowiadał `frankenphp-laravel`.

## Wyniki

### Stałe obciążenie (`50 RPS`, 60 s)

Wszyscy pięciu uczestnicy wykonali 100% żądań bez błędów przy 50 RPS.

| Uczestnik | p50 (ms) | p95 (ms) | p99 (ms) | Szczyt RAM (MiB) |
| --- | ---: | ---: | ---: | ---: |
| `rapira-symfony` | 1.230 | 1.780 | 1.978 | 66.75 |
| `swoole-symfony` | 1.171 | 1.831 | 2.322 | 57.54 |
| `caddy-laravel-rust` | 1.451 | 1.982 | 2.164 | 39.96 |
| `rapira-laravel` | 6.707 | 8.405 | 9.733 | 117.78 |
| `frankenphp-laravel` | 6.846 | 8.945 | 11.024 | 125.41 |

### Rampa do `2,000 RPS` (180 s)

Trzech uczestników obsłużyło wszystkie `180,087` żądań bez błędów i bez odrzuconych iteracji. Obaj uczestnicy na Laravel PHP nasycili się w okolicach `190 RPS`.

| Uczestnik | Najlepsze 10s RPS | p50 (ms) | p95 (ms) | p99 (ms) | Błędy HTTP (łącznie) | Szczyt RAM (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `rapira-symfony` | 1,944.0 | 0.807 | 1.221 | 1.714 | 0.00% | 65.80 |
| `swoole-symfony` | 1,944.0 | 0.782 | 1.577 | 2.139 | 0.00% | 58.10 |
| `caddy-laravel-rust` | 1,944.0 | 1.083 | 1.654 | 2.886 | 0.00% | 42.70 |
| `rapira-laravel` | 191.2 | 1,164.968 | 2,049.931 | 2,144.127 | 59.69% | 126.93 |
| `frankenphp-laravel` | 189.2 | 1,132.585 | 2,121.628 | 2,206.197 | 69.78% | 249.10 |

### Rampa limitu do `5,000 RPS` (180 s)

Rozpędziliśmy trzech szybkich uczestników do `5,000 RPS`, aby zmierzyć, gdzie każdy z nich osiąga nasycenie na 1 vCPU.

| Uczestnik | Najlepsze 10s RPS | Szczyt bez odrzuceń | p50 / p95 / p99 w najlepszym oknie (ms) | Błędy HTTP (łącznie) | Szczyt RAM (MiB) |
| --- | ---: | --- | --- | ---: | ---: |
| `swoole-symfony` | 3,430.0 | 3,193.7 RPS (p99 `4.46 ms`) | 392.81 / 550.45 / 2,009.49 | 0.05% (189 / 406,098) | 145.82 |
| `rapira-symfony` | 2,912.5 | 2,638.2 RPS (p99 `2.20 ms`) | 224.78 / 449.33 / 494.28 | 0.00% (0 / 371,582) | 93.85 |
| `caddy-laravel-rust` | 2,064.2 | 1,805.0 RPS (p99 `2.48 ms`) | 1.15 / 32.90 / 82.88 | 0.00% (0 / 281,564) | 407.31 |

## Wnioski z pomiarów

- **Koszt ORM dominuje w Laravel PHP**: zarówno `rapira-laravel` (`191.2 RPS`), jak i `frankenphp-laravel` (`189.2 RPS`) trafiły na ten sam limit CPU. Hydracja modeli Eloquent, konwersja `toArray()` i trzy zapytania na stronę listy pochłaniają większość czasu CPU. Przejście z FrankenPHP na Rapira VFS zmniejszyło szczyt RAM o 49% (`126.93` kontra `249.10 MiB`) i obniżyło odsetek błędów w rampie (`59.69%` kontra `69.78%`). Zmniejszyło też rozmiar obrazu z `691 MB` do `196 MB`. Przejście ze stosu `rapira-laravel` na stos `rapira-symfony` (Symfony, skalarna hydracja Doctrine, JIT, 2 workery) zwiększyło przepustowość `15.2x` (`191.2` do `2,912.5 RPS`).
- **Oba serwery PHP z Symfony wyprzedziły `caddy-laravel-rust` powyżej `2,000 RPS`**: na 1 vCPU `swoole-symfony` osiągnął `3,430.0 RPS` (`1.66x` `caddy-laravel-rust`), a `rapira-symfony` osiągnął `2,912.5 RPS` (`1.41x` `caddy-laravel-rust`). `caddy-laravel-rust` nasycił się przy `2,064.2 RPS` i ustabilizował w okolicach `1,910` - `1,950 RPS`, podczas gdy szczyt RAM wzrósł do `407.31 MiB`. Wykonywał ten sam wzorzec trzech zapytań na listę co Laravel PHP i dzielił limit 1 vCPU z osobnym proxy Caddy.
- **`rapira-symfony` kontra `swoole-symfony`**: `swoole-symfony` uzyskał o 18% wyższą szczytową przepustowość (`3,430.0` kontra `2,912.5 RPS`) i niższy RAM przy stałym obciążeniu (`57.54` kontra `66.75 MiB`). Swoole uruchamia PHP NTS z jednym wątkiem reaktora (`SWOOLE_REACTORS=1`), podczas gdy Rapira uruchamia PHP ZTS i pozostawił Tokio domyślną liczbę wątków hosta pod limitem `--cpus=1`. W `ramp2k` `rapira-symfony` osiągnął najniższe opóźnienia p95 (`1.221 ms`) i p99 (`1.714 ms`) spośród wszystkich pięciu uczestników. Przy przeciążeniu w `ramp5k` `rapira-symfony` utrzymał `0.00%` błędów HTTP i `494 ms` p99 w najlepszym oknie, podczas gdy `swoole-symfony` miał 189 błędów i `2,009 ms` p99 w najlepszym oknie. `rapira-symfony` zużywał też o 36% mniej szczytowego RAM (`93.85` kontra `145.82 MiB`) i miał obraz `192 MB` zamiast `622 MB`.
- **Gdzie `caddy-laravel-rust` nadal prowadzi**: `caddy-laravel-rust` dał najmniejszy obraz (`169 MB`) oraz najniższe zużycie RAM przy stałym obciążeniu (`39.96 MiB`) i w `ramp2k` (`42.70 MiB`). Jego opóźnienia pozostają niskie przy normalnym ruchu bez pul workerów PHP i budżetu pamięci OPcache.
- **Ograniczenia tego testu**: użyliśmy 3-minutowych ramp zamiast oryginalnej 20-minutowej rampy. Rootless Podman na tym hoście nie udostępniał kontrolera `cpuset` w cgroup v2, więc kontenery korzystały z limitów CFS `--cpus=1` jak w oryginalnym `compose.yaml`. Pojedynczy lokalny host ma też znacznie niższe opóźnienie sieciowe do MySQL niż zarządzana baza w chmurze.

## Podsumowanie

1. **Profiluj framework przed przepisaniem na inny język**: w tym API na 1 vCPU sam PHP nie był wąskim gardłem. Przejście ze stosu `rapira-laravel` na stos `rapira-symfony` wewnątrz PHP dało `15.2x` zysku. Zmiana serwera aplikacji dla tego samego kodu Eloquent obniżyła pamięć i liczbę błędów, a nie surowy wynik RPS.
2. **Dopasuj liczbę zapytań i hydrację do endpointu**: endpointy listujące z dużą liczbą odczytów płacą wysoki koszt za pełną hydrację grafu encji ORM przy każdym żądaniu. Jawne projekcje i złączenia ograniczają zarówno pracę bazy danych, jak i alokacje obiektów.
3. **Porównuj środowiska uruchomieniowe na podstawie pełnego zachowania**: przepustowość na jednym limicie to tylko jedna liczba. Opóźnienia ogonowe pod obciążeniem, zachowanie błędów przy przeciążeniu, szczytowa pamięć i rozmiar obrazu mają znaczenie na produkcji.

Zobacz przewodniki [Laravel](/pl/docs/frameworks/laravel) i [Symfony](/pl/docs/frameworks/symfony), aby uruchomić własne aplikacje na Rapira.
