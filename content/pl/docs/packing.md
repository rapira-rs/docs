---
title: Pakowanie aplikacji
description: Spakuj aplikację PHP do samodzielnego pliku wykonywalnego Rapiry i uruchamiaj ją z VFS /app w pamięci albo z katalogu rozpakowania.
---

Polecenie `rapira pack` osadza katalog aplikacji PHP wraz z jego plikiem `rapira.toml` w kopii pliku wykonywalnego `rapira`. Uruchom spakowany plik wykonywalny bez argumentów, aby serwować aplikację bezpośrednio z wirtualnego systemu plików (VFS) `/app` w pamięci, bez rozpakowywania plików na dysk.

Gdy środowisko wymaga plików na dysku albo działa na PHP 8.4, przekaż `--extract-dir` lub ustaw `RAPIRA_EXTRACT_DIR`, aby jednorazowo rozpakować paczkę i uruchamiać aplikację z dysku.

## Tworzenie spakowanego pliku wykonywalnego

Spakuj katalog aplikacji zawierający plik `rapira.toml` i pliki PHP:

```bash
rapira pack . -o dist/my-app
```

Uruchom utworzony plik wykonywalny bez argumentów:

```bash
./dist/my-app
```

Polecenie `rapira pack` przyjmuje następujące argumenty i opcje:

| Opcja | Domyślnie | Znaczenie |
| --- | --- | --- |
| `APP_DIR` | wymagane | Katalog zawierający aplikację PHP i plik `rapira.toml`. |
| `-o, --output <PATH>` | wymagane | Ścieżka wyjściowa spakowanego pliku wykonywalnego. Rapira zapisuje go atomowo i ustawia uprawnienia `0755`. |
| `--base <BINARY>` | uruchomiona `rapira` | Czysty plik wykonywalny `rapira` do osadzenia paczki. |
| `--config <REL>` | `rapira.toml` | Ścieżka do pliku `rapira.toml` względem `APP_DIR`. |
| `--php-ini <REL>` | nieustawione | Opcjonalna ścieżka do `php.ini` względem `APP_DIR`. |
| `--level <1..=22>` | `3` | Poziom kompresji Zstd dla osadzonych danych. |

Rapira sprawdza plik `rapira.toml` przed zapisaniem pliku binarnego i wymaga tabeli `[http]` lub `[grpc]`. Jeśli ustawiono `--php-ini`, plik musi istnieć jako zwykły plik wewnątrz `APP_DIR`.

Jeśli `--output` znajduje się wewnątrz `APP_DIR`, Rapira automatycznie pomija plik wyjściowy, aby plik binarny nie spakował samego siebie. Rapira odmawia ponownego pakowania już spakowanego pliku wykonywalnego; przekaż `--base` z czystym plikiem binarnym `rapira`, gdy uruchamiasz `pack` ze spakowanego pliku wykonywalnego.

## Obsługiwane platformy i limity paczki

`rapira pack` obsługuje **64-bitowe pliki wykonywalne ELF** w systemie Linux oraz **64-bitowe pliki wykonywalne Mach-O little-endian** w systemie macOS. Pliki wykonywalne Windows PE nie są obsługiwane.

W systemie macOS Rapira umieszcza paczkę wewnątrz `__LINKEDIT` przed `LC_CODE_SIGNATURE` i zapisuje podpis kodu ad-hoc SHA-256, dzięki czemu plik binarny uruchamia się bez dodatkowego kroku podpisywania. Rapira utrzymuje wyrównanie `LC_SYMTAB` z granicą podpisu, więc `codesign --force` zachowuje osadzoną paczkę.

Format paczki stosuje następujące reguły i limity:

- **Maksymalny rozmiar manifestu**: 64 MiB.
- **Maksymalny rozmiar nieskompresowanych danych**: 1 GiB.
- **Kontrola integralności**: podczas dekodowania paczki Rapira weryfikuje długość nieskompresowanych danych oraz skrót SHA-256.
- **Ścieżki i metadane**: wszystkie ścieżki plików i cele dowiązań symbolicznych muszą być prawidłowym UTF-8. Rapira zachowuje czasy modyfikacji plików i bity uprawnień (`0777`).
- **Dowiązania symboliczne**: obsługiwane są względne dowiązania symboliczne pozostające wewnątrz `APP_DIR` (maksymalna głębokość dowiązań to 40). Bezwzględne dowiązania symboliczne oraz dowiązania wykraczające poza `APP_DIR` kończą się błędem podczas `pack` i podczas dekodowania.
- **Pliki specjalne**: kolejki FIFO, gniazda oraz pliki urządzeń są odrzucane.

## VFS `/app` w pamięci {#vfs}

Gdy uruchamiasz spakowany plik wykonywalny bez `--extract-dir` i bez `RAPIRA_EXTRACT_DIR`, Rapira montuje paczkę w pamięci pod ścieżką `/app` i uruchamia `/app/<config>`. Zarówno ścieżki `/app/...`, jak i `file:///app/...` rozwiązują się wewnątrz VFS.

> [!NOTE]
> VFS w pamięci wymaga **PHP 8.5 lub nowszego**. Na PHP 8.4 uruchomienie spakowanego pliku wykonywalnego bez `--extract-dir` ani `RAPIRA_EXTRACT_DIR` kończy się kodem wyjścia `1`.

Ścieżki spoza `/app` oraz schematy strumieni inne niż `file` (takie jak `php://`, `phar://` i `http://`) przechodzą bez zmian do PHP i systemu plików hosta.

### System plików tylko do odczytu

VFS `/app` jest ściśle tylko do odczytu. Operacja `stat` w VFS usuwa bity uprawnień zapisu (`mode & 0555`), a funkcje `is_writable()`, `is_writeable()` oraz `SplFileInfo::isWritable()` zwracają `false` dla ścieżek wewnątrz `/app`.

Następujące operacje zapisu, zmiany metadanych i tworzenia dowiązań kończą się błędem `EROFS` (`Read-only file system`), gdy dotyczą `/app`:

- Otwarcie pliku w trybie zapisu (`w`, `a`, `x`, `c` lub `+`) albo wywołanie `file_put_contents()`.
- `unlink()`, `mkdir()`, `rmdir()` oraz `rename()`, gdy źródło albo cel znajduje się wewnątrz `/app`.
- `touch()`, `chmod()`, `chown()`, `lchown()`, `chgrp()` oraz `lchgrp()`.
- `symlink()`, gdy miejsce docelowe dowiązania znajduje się wewnątrz `/app` (utworzenie na hoście dowiązania symbolicznego wskazującego `/app/...` jest dozwolone).
- `link()`, gdy cel albo dowiązanie znajduje się wewnątrz `/app`.

Pliki tworzone w czasie działania, takie jak logi, sesje, pamięci podręczne i przesyłane pliki, zapisuj do zapisywalnego katalogu hosta (na przykład `/tmp`) albo do zewnętrznego magazynu.

### Katalog roboczy, `include_path` i `open_basedir`

Każdy worker startuje z lokalnym dla wątku katalogiem roboczym VFS ustawionym na katalog swojego skryptu wejściowego w `/app`. Funkcja `getcwd()` zwraca wirtualną ścieżkę w `/app`, a `chdir()` przełącza między katalogami `/app` i katalogami hosta.

`include`, `require`, `include_once`, `require_once` oraz `fopen()` z `use_include_path` rozwiązują ścieżki względne względem katalogu roboczego VFS, bez ujawniania `.` do katalogu procesu hosta. Jawne katalogi hosta w `include_path` nadal rozwiązują się w systemie plików hosta.

Ograniczenia PHP `open_basedir` obowiązują dla otwierania plików w VFS, wbudowanych funkcji `stat`, `copy()`, `linkinfo()`, odczytu katalogów, `glob()`, `glob://`, `GlobIterator`, `realpath()`, `readlink()`, `chdir()`, `SplFileInfo` oraz `SplFileObject`.

### Obsługiwane API PHP i procesy potomne

Obsługa VFS obejmuje zwykłe strumienie plikowe (`fopen`, `file_get_contents`, `parse_ini_file`, `fseek`, `feof`, współdzielony `flock` z `LOCK_SH` lub `LOCK_UN`), funkcje `stat`, `copy`, `linkinfo`, iterację katalogów (`opendir`, `scandir`, `DirectoryIterator`, `FilesystemIterator`, `RecursiveDirectoryIterator`), `realpath`, `readlink`, `SplFileInfo`, `SplFileObject` oraz `glob()` / `glob://` / `GlobIterator` (`GLOB_MARK`, `GLOB_NOSORT`, `GLOB_NOCHECK`, `GLOB_NOESCAPE`, `GLOB_BRACE`, `GLOB_ONLYDIR`). Wyłączna blokada `flock(..., LOCK_EX)` kończy się błędem `EROFS` dla strumieni VFS.

VFS `/app` istnieje wyłącznie wewnątrz Rapiry i PHP. Procesy potomne uruchomione przez `proc_open()`, `exec()` lub rozszerzenia natywne nie widzą `/app`; widzą jedynie system plików hosta i dziedziczą katalog roboczy procesu hosta.

## Konfiguracja, pliki statyczne i `sendFile()`

Ścieżki względne w osadzonym pliku `rapira.toml` rozwiązują się względem katalogu `/app/<config>`. Następujące klucze czytają bezpośrednio z VFS `/app`:

- `http.pool.entrypoint` i `grpc.pool.entrypoint`
- `http.static.root`
- `http.sendfile.root`
- `grpc.descriptor_set` (gdy wskazuje ścieżkę pliku zamiast adresu URL HTTP(S))
- `grpc.auth.tokens_file`

Następujące ustawienia zawsze używają systemu plików hosta i muszą wskazywać zapisywalne ścieżki na hoście:

- `http.uploads.dir` (domyślnie katalog tymczasowy hosta)
- `server.pidfile`
- gniazda nasłuchu `unix:` w sekcjach `[http]`, `[grpc]` i `[observability]`

Gdy `http.static.root` wskazuje ścieżkę pod `/app`, [middleware plików statycznych](/pl/docs/static-files) serwuje niezmienne bajty VFS bezpośrednio z pamięci bez wywołań systemowych dysku i bez limitów dyskowej pamięci podręcznej plików (1 sekunda TTL, limit 256 KiB na plik, łączny limit 16 MiB).

W trybie Dispatcher metoda [`Exchange::sendFile()`](/pl/docs/dispatcher#wysyłanie-pliku) rozwiązuje katalogi główne `/app` i ścieżki względne względem katalogu roboczego VFS oraz przesyła bajty strumieniowo bezpośrednio z pamięci VFS. Katalogi główne VFS i hosta pozostają ściśle odizolowane: katalog główny `/app` odrzuca ścieżki hosta, a katalog główny hosta odrzuca ścieżki `/app`.

## `php.ini` i OPcache {#php-ini-opcache}

Gdy zmienna `PHPRC` jest nieustawiona lub pusta, spakowany plik wykonywalny ignoruje pliki `php.ini` hosta oraz `PHP_INI_SCAN_DIR`:

- Jeśli przekazano `--php-ini <REL>`, Rapira wczytuje ten osadzony plik (bezpośrednio z pamięci w trybie VFS albo z rozpakowanego pliku w trybie `--extract-dir`).
- Jeśli pominięto `--php-ini`, PHP używa swoich wbudowanych wartości domyślnych (oraz domyślnych ustawień Rapiry `display_errors=0` i `log_errors=1`).

Gdy zmienna `PHPRC` jest ustawiona i niepusta, wartości `PHPRC` i `PHP_INI_SCAN_DIR` z hosta nadpisują osadzony `php.ini`.

W trybie VFS Rapira automatycznie konfiguruje OPcache przed jego inicjalizacją:

- Ustawia globalnie `opcache.validate_timestamps = 0`, `opcache.validate_permission = 0`, `opcache.file_update_protection = 0` oraz `opcache.revalidate_path = 1`.
- Instaluje wszystkie hooki funkcji VFS, `glob://` oraz SPL przed uruchomieniem `opcache.preload`, dzięki czemu skrypty preload wewnątrz `/app` działają.
- Miesza skrót SHA-256 manifestu paczki z `zend_system_id`, dzięki czemu wpisy `opcache.file_cache` nigdy nie kolidują między różnymi wersjami spakowanej paczki.

> [!NOTE]
> Uruchomienie więcej niż jednego workera łącznie we wszystkich pulach przy włączonym OPcache wymaga PHP 8.4.29, 8.5.14 lub 8.6.1 albo nowszego. PHP 8.5 i PHP 8.6 domyślnie włączają OPcache. W starszym wydaniu poprawkowym (takim jak PHP 8.6.0) uruchomienie kończy się błędem, chyba że ustawisz łączną liczbę workerów na `1` albo ustawisz `opcache.enable = 0` w `--php-ini` lub przez `PHPRC`.

Ponieważ VFS `/app` w pamięci jest niezmienny, przeładowanie (`SIGUSR2` lub `SIGHUP`) ponownie uruchamia aplikacje i resetuje pamięć OPcache, ale zachowuje tę samą paczkę. Zastąp i uruchom ponownie spakowany plik wykonywalny, aby wdrożyć nowy kod aplikacji.

## Rozpakowanie na dysk za pomocą `--extract-dir` {#extract-dir}

Aby uruchamiać spakowany plik wykonywalny z dysku zamiast z VFS w pamięci, przekaż `--extract-dir <DIR>` lub ustaw `RAPIRA_EXTRACT_DIR`:

```bash
./my-app --extract-dir /var/cache/my-app
```

```bash
RAPIRA_EXTRACT_DIR=/var/cache/my-app ./my-app
```

Opcja `--extract-dir` ma pierwszeństwo przed zmienną `RAPIRA_EXTRACT_DIR`. Puste wartości `RAPIRA_EXTRACT_DIR` są ignorowane.

Rapira rozpakowuje paczkę atomowo do `<DIR>/<first-16-hex-of-manifest-sha256>/`. Jeśli ten katalog zawiera już plik `rapira.toml` z paczki, Rapira używa go ponownie bez ponownego zapisywania plików. Nowa wersja paczki otrzymuje inny katalog o nazwie opartej na skrócie.

Opcja `--extract-dir` działa na PHP 8.4, PHP 8.5 i PHP 8.6. Ma zastosowanie tylko przy uruchamianiu spakowanego pliku wykonywalnego bez podpolecenia; przekazanie `--extract-dir` z `serve`, `pack` albo do niespakowanego pliku binarnego kończy się kodem wyjścia `1`.

## Uruchamianie spakowanego pliku binarnego w kontenerze

Spakuj aplikację na etapie budowania i skopiuj wyłącznie spakowany plik binarny do [obrazu Distroless](/pl/docs/intro/installation#distroless). Obraz końcowy nie potrzebuje katalogu `/app`:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6 AS builder
WORKDIR /src
COPY . /src
# Zainstaluj tutaj zależności Composera i utwórz cache frameworka.
RUN rapira pack /src -o /usr/local/bin/my-app

FROM ghcr.io/rapira-rs/rapira:php8.6-distroless
COPY --from=builder /usr/local/bin/my-app /usr/local/bin/my-app
ENTRYPOINT ["/usr/local/bin/my-app"]
CMD []
```

Uruchom kontener z `--init`, głównym systemem plików tylko do odczytu oraz zapisywalnym punktem montowania `/tmp`:

```bash
docker run --init --read-only --tmpfs /tmp:rw,mode=1777 -p 8000:8000 my-app
```

W frameworkach takich jak [Laravel](/pl/docs/frameworks/laravel) i [Symfony](/pl/docs/frameworks/symfony) wygeneruj wcześniej pamięci podręczne konfiguracji, tras i szablonów przed uruchomieniem `rapira pack`, loguj na `stderr` i skonfiguruj pamięci podręczne czasu wykonania, sesje oraz kolejki tak, aby używały `/tmp` lub zewnętrznych magazynów.

<section class="faq-section">
<details class="faq-item">
<summary>Czy spakowany plik wykonywalny nadal może uruchamiać <code>serve</code> lub <code>pack</code>?</summary>
<div class="faq-answer">

Tak. Uruchomienie `./my-app serve /path/to/rapira.toml` ignoruje osadzoną paczkę i obsługuje wskazany zewnętrzny plik konfiguracyjny. Uruchomienie `./my-app pack` wymaga podania `--base <CLEAN_BIN>`, ponieważ Rapira odmawia ponownego pakowania już spakowanego pliku wykonywalnego.

</div>
</details>
<details class="faq-item">
<summary>Czy <code>rapira pack</code> dołącza <code>libphp.so</code>?</summary>
<div class="faq-answer">

Polecenie `rapira pack` osadza katalog aplikacji w bazowym pliku wykonywalnym `rapira`. Nie dołącza zewnętrznych bibliotek współdzielonych. Użyj [statycznej binarki wydania dla Linuksa](/pl/docs/intro/installation/#static-linux) z `--base`, aby utworzyć jeden samowystarczalny plik z osadzonym PHP i aplikacją. Jeśli bazowy plik binarny `rapira` jest dynamicznie zlinkowany z `libphp.so`, zachowaj pasującą bibliotekę `libphp.so` na hoście albo użyj pasującego obrazu kontenera `ghcr.io/rapira-rs/rapira`.

</div>
</details>
</section>
