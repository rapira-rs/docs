---
title: "Spakuj aplikację PHP do jednego pliku binarnego za pomocą rapira pack"
date: 2026-12-02
description: "Osadź aplikację PHP w pliku wykonywalnym Rapiry i serwuj ją z VFS /app w pamięci, z wynikami benchmarków i praktycznymi zastosowaniami."
author: Rapira Team
image: /blog/rapira-pack/preview.jpg
imageDark: /blog/rapira-pack/preview-dark.jpg
---

Wdrożenie aplikacji PHP zwykle oznacza dostarczanie tysięcy plików w katalogu `vendor/`, utrzymywanie spójnych ścieżek między budowaniem a uruchomieniem oraz ochronę drzewa kodu przed przypadkowymi zapisami. W wersji Rapira 0.10 polecenie `rapira pack` osadza katalog aplikacji, plik `rapira.toml` oraz opcjonalny plik `php.ini` w kopii pliku wykonywalnego `rapira`. Uruchom wynikowy plik binarny bez argumentów, a Rapira będzie serwować aplikację z wirtualnego systemu plików (VFS) `/app` w pamięci, bez rozpakowywania plików na dysk.

> [!NOTE]
> Polecenie `rapira pack` wymaga wersji Rapira 0.10 lub nowszej i obsługuje 64-bitowe pliki ELF (Linux) oraz 64-bitowe pliki Mach-O (macOS). VFS `/app` w pamięci wymaga PHP 8.5 lub nowszego; na PHP 8.4 uruchom ten sam plik binarny z opcją `--extract-dir` lub zmienną `RAPIRA_EXTRACT_DIR`.

## Jak to działa

Spakuj katalog aplikacji jednym poleceniem, a następnie uruchom wynikowy plik wykonywalny bezpośrednio:

```bash
rapira pack . -o dist/my-app --php-ini php.ini
./dist/my-app
```

Polecenie `rapira pack` archiwizuje zwykłe pliki, katalogi, uprawnienia, czasy modyfikacji oraz względne dowiązania symboliczne w katalogu głównym aplikacji, stosując kompresję Zstd i skrót SHA-256 danych. W systemie macOS osadza paczkę wewnątrz `__LINKEDIT` i zapisuje podpis ad-hoc SHA-256, dzięki czemu plik binarny uruchamia się bez dodatkowego kroku podpisywania.

Przy starcie Rapira weryfikuje dane i montuje paczkę w pamięci pod ścieżką `/app`:

- **PHP SAPI VFS**: PHP odczytuje `/app` przez przechwycone strumienie plikowe, `include` i `require`, `stat`, iteratory katalogów, `glob()`, `SplFileInfo` oraz `open_basedir`. Ścieżki spoza `/app` oraz inne schematy strumieni (`php://`, `phar://`, `http://`) przechodzą bez zmian do systemu plików hosta.
- **Drzewo kodu tylko do odczytu**: każda operacja zapisu, zmiany metadanych lub tworzenia dowiązań wewnątrz `/app` kończy się błędem `EROFS`, a funkcja `is_writable()` zwraca `false`.
- **Serwowanie bezpośrednio z pamięci**: gdy `http.static.root` lub `http.sendfile.root` wskazuje ścieżkę pod `/app`, Rapira przesyła strumieniowo niezmienne bajty bezpośrednio z pamięci VFS, bez wywołań systemowych dysku.
- **Gotowy na OPcache**: tryb VFS ustawia globalnie `opcache.validate_timestamps = 0` i miesza skrót manifestu paczki z `zend_system_id`, dzięki czemu wpisy `opcache.file_cache` nigdy nie kolidują między wydaniami.

Jeśli środowisko wymaga plików na dysku, przekaż `--extract-dir <DIR>` lub ustaw `RAPIRA_EXTRACT_DIR`. Rapira rozpakowuje paczkę atomowo do katalogu o nazwie opartej na skrócie i używa go ponownie przy kolejnych uruchomieniach.

## Wyniki benchmarków

Spakowanych plików binarnych z VFS `/app` użyliśmy już w naszym [benchmarku Chirper dla Laravel Rust kontra PHP](/pl/blog/laravel-rust-benchmark/) (1 vCPU, MySQL 8.4, włączona kompresja gzip) oraz w mikrobenchmarkach VFS na PHP 8.6.1-dev ZTS.

| Obciążenie | Pomiar | Kontekst |
| --- | ---: | --- |
| `rapira-symfony` spakowana binarka / obraz | `14.94 MiB` / `192 MB` | Symfony 8.2 + Doctrine; `622 MB` na Swoole (`-69%` rozmiaru obrazu) |
| `rapira-symfony` limit (`1 vCPU`) | `2,912.5 RPS` (`0.00%` błędów) | `0.807 ms` p50 / `1.714 ms` p99 przy `2,000 RPS`; `93.85 MiB` szczytowego RAM |
| `rapira-laravel` spakowana binarka / obraz | `18.09 MiB` / `196 MB` | Laravel 13.42 + Octane; `691 MB` na FrankenPHP (`-72%` rozmiaru obrazu) |
| `rapira-laravel` szczyt RAM (`ramp2k`) | `126.93 MiB` | `-49%` kontra FrankenPHP (`249.10 MiB`) na tym samym kodzie Laravela |
| `static-4k` (VFS `/app` kontra pamięć podręczna dysku) | `866,097 req/s` | `+12.8%` kontra zoptymalizowana dyskowa pamięć podręczna (`767,597 req/s`), `6.96 us/req` IO CPU |
| Odczyty PHP VFS (`read` / `stat` / `glob`) | `603k` / `464k` / `534k req/s` | Zero dyskowego I/O wewnątrz VFS `/app` |
| Opóźnienie startu (mediana z 7 uruchomień) | `39.64 ms` | VFS w pamięci (`66.72 ms` `--extract-dir` na zimno, `17.07 ms` na ciepło) |

Współczynniki kompresji są praktyczne także dla pełnych drzew frameworków: aplikacja Symfony 8.1 z 2,763 plikami (`10.4 MB` przed kompresją) skompresowała się do `2.14 MB`, a drzewo Laravel 13.44 o rozmiarze `74 MB` skompresowało się do `14.3 MB`.

## Zastosowania

- **Minimalne kontenery Distroless**: uruchom Composera, wygeneruj pamięci podręczne frameworka i wywołaj `rapira pack` na etapie budowania, a następnie skopiuj jeden plik wykonywalny do `ghcr.io/rapira-rs/rapira:php8.6-distroless`. Obraz końcowy nie ma katalogu `/app` i działa z `--read-only --tmpfs /tmp:rw,mode=1777`.
- **Wdrożenia na VM i edge jako pojedynczy artefakt**: dystrybuuj jeden podpisany plik binarny ze zweryfikowaną paczką SHA-256 zamiast synchronizować tysiące plików PHP i dowiązań symbolicznych między hostami.
- **Niezmienny kod produkcyjny**: ponieważ `/app` odrzuca wszystkie zapisy błędem `EROFS`, skompromitowane żądanie nie może zmienić plików źródłowych PHP na dysku, podczas gdy logi, sesje, pamięci podręczne i przesyłane pliki pozostają odizolowane w `/tmp` lub zewnętrznych magazynach.
- **Samodzielne usługi wewnętrzne**: spakuj API w Symfony, Laravelu lub czystym PHP razem z plikami `rapira.toml` i `php.ini`, aby każdy operator mógł uruchomić je poleceniem `./my-app`.

## Dlaczego warto używać `rapira pack`

- **Mniejsze artefakty i szybsze pobieranie**: Zstd kompresuje drzewa PHP i `vendor` w przybliżeniu 5:1, a obrazy Distroless pomijają narzędzia powłoki oraz rozpakowane warstwy źródeł.
- **Zero dyskowego I/O dla odczytów aplikacji**: zasoby statyczne, `Exchange::sendFile()` oraz odczyty skryptów PHP pochodzą bezpośrednio z niezmiennej pamięci.
- **Odizolowana konfiguracja**: osadzone pliki `rapira.toml` i `--php-ini` są dostarczane razem z plikiem binarnym, podczas gdy `PHPRC` nadal pozwala operatorom nadpisywać ustawienia PHP w czasie działania.
- **Przejrzyste granice operacyjne**: kod pozostaje tylko do odczytu wewnątrz `/app`, podczas gdy zapisywalne ścieżki (`http.uploads.dir`, `server.pidfile`, `/tmp`, zewnętrzne pamięci podręczne) pozostają jawnie określone.

Pamiętaj, że polecenie `rapira pack` osadza aplikację w bazowym pliku binarnym `rapira` i nie dołącza zewnętrznych bibliotek współdzielonych; gdy bazowy plik binarny jest dynamicznie zlinkowany z `libphp.so`, uruchamiaj go obok pasującej biblioteki `libphp.so` albo wewnątrz pasującego obrazu kontenera `ghcr.io/rapira-rs/rapira`.

Szczegóły implementacji opisuje [`rapira-rs/rapira#351`](https://github.com/rapira-rs/rapira/pull/351), a pełną konfigurację testów dla spakowanych plików binarnych znajdziesz we wpisie [Laravel Rust vs PHP](/pl/blog/laravel-rust-benchmark/).
