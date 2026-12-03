---
title: Empaquetar una aplicación
description: "Empaqueta una aplicación PHP en un ejecutable independiente de Rapira y ejecútala desde el VFS /app en memoria o un directorio de extracción."
---

El comando `rapira pack` incrusta un directorio de aplicación PHP y su `rapira.toml` en una copia del ejecutable `rapira`. Ejecuta el ejecutable empaquetado sin argumentos para servir la aplicación directamente desde un sistema de archivos virtual (VFS) `/app` en memoria, sin extraer archivos al disco.

Cuando un entorno necesita archivos en disco o ejecuta PHP 8.4, pasa `--extract-dir` o define `RAPIRA_EXTRACT_DIR` para extraer el paquete una vez y ejecutar desde el disco.

## Crear un ejecutable empaquetado

Empaqueta un directorio de aplicación que contenga `rapira.toml` y tus archivos PHP:

```bash
rapira pack . -o dist/my-app
```

Ejecuta el ejecutable resultante sin argumentos:

```bash
./dist/my-app
```

`rapira pack` acepta estos argumentos y opciones:

| Opción | Por defecto | Significado |
| --- | --- | --- |
| `APP_DIR` | obligatorio | Directorio que contiene la aplicación PHP y `rapira.toml`. |
| `-o, --output <PATH>` | obligatorio | Ruta de salida del ejecutable empaquetado. Rapira escribe de forma atómica y asigna el modo `0755`. |
| `--base <BINARY>` | el `rapira` en ejecución | Ejecutable `rapira` limpio en el que incrustar el paquete. |
| `--config <REL>` | `rapira.toml` | Ruta de `rapira.toml` relativa a `APP_DIR`. |
| `--php-ini <REL>` | sin definir | Ruta opcional de `php.ini` relativa a `APP_DIR`. |
| `--level <1..=22>` | `3` | Nivel de compresión Zstd para la carga útil incrustada. |

Rapira valida `rapira.toml` antes de escribir el binario y requiere una tabla `[http]` o `[grpc]`. Si `--php-ini` está definido, el archivo debe existir como un archivo regular dentro de `APP_DIR`.

Si `--output` queda dentro de `APP_DIR`, Rapira omite el archivo de salida automáticamente para que el binario no se empaquete a sí mismo. Rapira rechaza volver a empaquetar un ejecutable ya empaquetado; pasa `--base` con un binario `rapira` limpio cuando ejecutes `pack` desde un ejecutable empaquetado.

## Destinos compatibles y límites del paquete

`rapira pack` admite ejecutables **ELF de 64 bits** en Linux y ejecutables **Mach-O little-endian de 64 bits** en macOS. Los ejecutables PE de Windows no son compatibles.

En macOS, Rapira coloca el paquete dentro de `__LINKEDIT` antes de `LC_CODE_SIGNATURE` y escribe una firma de código SHA-256 ad hoc para que el binario se ejecute sin un paso adicional de firma. Rapira mantiene `LC_SYMTAB` alineado con el límite de la firma para que `codesign --force` conserve el paquete incrustado.

El formato del paquete aplica estas reglas y límites:

- **Tamaño máximo del manifiesto**: 64 MiB.
- **Carga útil máxima sin comprimir**: 1 GiB.
- **Comprobación de integridad**: Rapira verifica la longitud de la carga útil sin comprimir y el resumen SHA-256 cuando decodifica el paquete.
- **Rutas y metadatos**: Todas las rutas de archivos y destinos de enlaces simbólicos deben ser UTF-8 válidos. Rapira conserva las fechas de modificación y los bits de permisos (`0777`) de los archivos.
- **Enlaces simbólicos**: Se admiten enlaces simbólicos relativos que permanezcan dentro de `APP_DIR` (profundidad máxima de enlaces: 40). Los enlaces simbólicos absolutos y los enlaces que salen de `APP_DIR` fallan durante `pack` y durante la decodificación.
- **Archivos especiales**: Se rechazan los FIFO, los sockets y los nodos de dispositivo.

## VFS `/app` en memoria {#vfs}

Cuando ejecutas un ejecutable empaquetado sin `--extract-dir` ni `RAPIRA_EXTRACT_DIR`, Rapira monta el paquete en memoria en `/app` y arranca `/app/<config>`. Tanto las rutas `/app/...` como `file:///app/...` se resuelven dentro del VFS.

> [!NOTE]
> El VFS en memoria requiere **PHP 8.5 o posterior**. En PHP 8.4, ejecutar un ejecutable empaquetado sin `--extract-dir` ni `RAPIRA_EXTRACT_DIR` sale con el código `1`.

Las rutas fuera de `/app` y los esquemas de stream distintos de `file` (como `php://`, `phar://` y `http://`) pasan a PHP y al sistema de archivos del host sin cambios.

### Sistema de archivos de solo lectura

El VFS `/app` es estrictamente de solo lectura. La operación `stat` del VFS elimina los bits de permiso de escritura (`mode & 0555`), y `is_writable()`, `is_writeable()` y `SplFileInfo::isWritable()` devuelven `false` para las rutas dentro de `/app`.

Estas operaciones de escritura, metadatos y enlaces fallan con `EROFS` (`Read-only file system`) cuando apuntan a `/app`:

- Abrir un archivo con un modo de escritura (`w`, `a`, `x`, `c` o `+`) o llamar a `file_put_contents()`.
- `unlink()`, `mkdir()`, `rmdir()` y `rename()` cuando el origen o el destino está dentro de `/app`.
- `touch()`, `chmod()`, `chown()`, `lchown()`, `chgrp()` y `lchgrp()`.
- `symlink()` cuando el destino del enlace está dentro de `/app` (crear un enlace simbólico en el host que apunte a `/app/...` está permitido).
- `link()` cuando el objetivo o el enlace está dentro de `/app`.

Escribe archivos en tiempo de ejecución como registros, sesiones, cachés y subidas en un directorio del host con permiso de escritura (por ejemplo `/tmp`) o en almacenamiento externo.

### Directorio de trabajo, `include_path` y `open_basedir`

Cada worker empieza con un directorio de trabajo del VFS local al hilo establecido en el directorio de su script de entrada `/app`. `getcwd()` devuelve la ruta virtual bajo `/app`, y `chdir()` alterna entre directorios de `/app` y directorios del host.

`include`, `require`, `include_once`, `require_once` y `fopen()` con `use_include_path` resuelven las rutas relativas respecto al directorio de trabajo del VFS sin filtrar `.` al directorio del proceso en el host. Los directorios explícitos del host en `include_path` siguen resolviéndose en el sistema de archivos del host.

Las restricciones de `open_basedir` de PHP se aplican a las aperturas de archivos en el VFS, a las funciones integradas de `stat`, `copy()`, `linkinfo()`, las lecturas de directorios, `glob()`, `glob://`, `GlobIterator`, `realpath()`, `readlink()`, `chdir()`, `SplFileInfo` y `SplFileObject`.

### API de PHP compatibles y subprocesos

Los hooks del VFS cubren los streams de archivos planos (`fopen`, `file_get_contents`, `parse_ini_file`, `fseek`, `feof` y `flock` compartido con `LOCK_SH` o `LOCK_UN`). También admiten funciones `stat`, `copy`, `linkinfo`, `realpath`, `readlink`, `SplFileInfo`, `SplFileObject` e iteración de directorios (`opendir`, `scandir`, `DirectoryIterator`, `FilesystemIterator`, `RecursiveDirectoryIterator`). La coincidencia de patrones admite `glob()`, `glob://` y `GlobIterator` con `GLOB_MARK`, `GLOB_NOSORT`, `GLOB_NOCHECK`, `GLOB_NOESCAPE`, `GLOB_BRACE` y `GLOB_ONLYDIR`. El bloqueo exclusivo `flock(..., LOCK_EX)` falla con `EROFS` en los streams del VFS.

El VFS `/app` existe solo dentro de Rapira y PHP. Los subprocesos iniciados con `proc_open()`, `exec()` o extensiones nativas no ven `/app`; ven solo el sistema de archivos del host y heredan el directorio de trabajo del proceso del host.

## Configuración, archivos estáticos y `sendFile()`

Las rutas relativas en un `rapira.toml` incrustado se resuelven respecto al directorio de `/app/<config>`. Estas claves leen directamente desde el VFS `/app`:

- `http.pool.entrypoint` y `grpc.pool.entrypoint`
- `http.static.root`
- `http.sendfile.root`
- `grpc.descriptor_set` (cuando se define como una ruta de archivo en lugar de una URL HTTP(S))
- `grpc.auth.tokens_file`

Estos ajustes usan siempre el sistema de archivos del host y deben apuntar a rutas del host con permiso de escritura:

- `http.uploads.dir` (por defecto el directorio temporal del host)
- `server.pidfile`
- Los sockets de escucha `unix:` en `[http]`, `[grpc]` y `[observability]`

Cuando `http.static.root` apunta bajo `/app`, el [middleware de archivos estáticos](/es/docs/static-files) sirve directamente desde memoria los bytes inmutables del VFS sin llamadas al sistema de disco ni los límites de la caché de archivos en disco (TTL de 1 segundo, límite de 256 KiB por archivo, límite total de 16 MiB).

En modo Dispatcher, [`Exchange::sendFile()`](/es/docs/dispatcher#enviar-un-archivo) resuelve las raíces `/app` y las rutas relativas respecto al directorio de trabajo del VFS y transmite los bytes directamente desde la memoria del VFS. Las raíces del VFS y las raíces del host permanecen estrictamente aisladas: una raíz `/app` rechaza rutas del host, y una raíz del host rechaza rutas `/app`.

## `php.ini` y OPcache {#php-ini-opcache}

Cuando `PHPRC` no está definido o está vacío, un ejecutable empaquetado ignora los archivos `php.ini` del host y `PHP_INI_SCAN_DIR`:

- Si pasaste `--php-ini <REL>`, Rapira carga ese archivo incrustado (directamente desde memoria en modo VFS, o desde el archivo extraído en modo `--extract-dir`).
- Si omitiste `--php-ini`, PHP usa sus valores por defecto integrados (además de los valores predeterminados de Rapira `display_errors=0` y `log_errors=1`).

Cuando `PHPRC` está definido y no está vacío, las variables del host `PHPRC` y `PHP_INI_SCAN_DIR` sustituyen al `php.ini` incrustado.

En modo VFS, Rapira configura OPcache automáticamente antes de que OPcache se inicialice:

- Define `opcache.validate_timestamps = 0`, `opcache.validate_permission = 0`, `opcache.file_update_protection = 0` y `opcache.revalidate_path = 1` de forma global.
- Instala todos los hooks del VFS para funciones, `glob://` y SPL antes de que se ejecute `opcache.preload`, de modo que los scripts de precarga dentro de `/app` funcionen.
- Mezcla el resumen SHA-256 del manifiesto del paquete en `zend_system_id`, de modo que las entradas de `opcache.file_cache` nunca colisionen entre distintas versiones del paquete empaquetado.

> [!NOTE]
> Ejecutar más de un worker entre todos los pools con OPcache activado requiere PHP 8.4.29, 8.5.14 o 8.6.1 o posterior. PHP 8.5 y PHP 8.6 activan OPcache por defecto. En una versión de parche anterior (como PHP 8.6.0), el arranque falla salvo que definas el total de workers en `1` o definas `opcache.enable = 0` en `--php-ini` o mediante `PHPRC`.

Como el VFS `/app` es inmutable en memoria, una recarga (`SIGUSR2` o `SIGHUP`) recicla las aplicaciones y reinicia la memoria de OPcache, pero conserva el mismo paquete. Sustituye y reinicia el ejecutable empaquetado para desplegar código nuevo de la aplicación.

## Extraer a disco con `--extract-dir` {#extract-dir}

Para ejecutar un ejecutable empaquetado desde el disco en lugar de desde el VFS en memoria, pasa `--extract-dir <DIR>` o define `RAPIRA_EXTRACT_DIR`:

```bash
./my-app --extract-dir /var/cache/my-app
```

```bash
RAPIRA_EXTRACT_DIR=/var/cache/my-app ./my-app
```

`--extract-dir` tiene prioridad sobre `RAPIRA_EXTRACT_DIR`. Los valores vacíos de `RAPIRA_EXTRACT_DIR` se ignoran.

Rapira extrae el paquete de forma atómica en `<DIR>/<first-16-hex-of-manifest-sha256>/`. Si ese directorio ya contiene el `rapira.toml` del paquete, Rapira lo reutiliza sin volver a escribir archivos. Una versión nueva del paquete obtiene un directorio de hash distinto.

`--extract-dir` funciona en PHP 8.4, PHP 8.5 y PHP 8.6. Se aplica solo al ejecutar un ejecutable empaquetado sin subcomando; pasar `--extract-dir` con `serve`, `pack` o un binario sin empaquetar sale con el código `1`.

## Ejecutar un binario empaquetado en un contenedor

Empaqueta la aplicación en una etapa de compilación y copia solo el binario empaquetado en una [imagen Distroless](/es/docs/intro/installation#distroless). La imagen final no necesita directorio `/app`:

```dockerfile
FROM ghcr.io/rapira-rs/rapira:php8.6 AS builder
WORKDIR /src
COPY . /src
# Instala aquí las dependencias de Composer y precalienta las cachés del framework.
RUN rapira pack /src -o /usr/local/bin/my-app

FROM ghcr.io/rapira-rs/rapira:php8.6-distroless
COPY --from=builder /usr/local/bin/my-app /usr/local/bin/my-app
ENTRYPOINT ["/usr/local/bin/my-app"]
CMD []
```

Ejecuta el contenedor con `--init`, un sistema de archivos raíz de solo lectura y un montaje de `/tmp` con permiso de escritura:

```bash
docker run --init --read-only --tmpfs /tmp:rw,mode=1777 -p 8000:8000 my-app
```

Para frameworks como [Laravel](/es/docs/frameworks/laravel) y [Symfony](/es/docs/frameworks/symfony), precalienta las cachés de configuración, rutas y plantillas antes de `rapira pack`, registra en `stderr` y configura las cachés, sesiones y colas en tiempo de ejecución para que usen `/tmp` o almacenes externos.

<section class="faq-section">
<details class="faq-item">
<summary>¿Puede un ejecutable empaquetado seguir ejecutando <code>serve</code> o <code>pack</code>?</summary>
<div class="faq-answer">

Sí. Ejecutar `./my-app serve /path/to/rapira.toml` ignora el paquete incrustado y sirve ese archivo de configuración externo. Ejecutar `./my-app pack` requiere `--base <CLEAN_BIN>` porque Rapira rechaza volver a empaquetar un ejecutable ya empaquetado.

</div>
</details>
<details class="faq-item">
<summary>¿Incluye <code>rapira pack</code> la biblioteca <code>libphp.so</code>?</summary>
<div class="faq-answer">

`rapira pack` incrusta el directorio de tu aplicación en el ejecutable `rapira` base. No incluye bibliotecas compartidas externas. Usa un [binario estático de release para Linux](/es/docs/intro/installation/#static-linux) con `--base` para crear un único archivo autocontenido con PHP y tu aplicación incrustados. Si el binario `rapira` base enlaza dinámicamente con `libphp.so`, mantén la biblioteca `libphp.so` correspondiente en el host o usa la imagen de contenedor `ghcr.io/rapira-rs/rapira` correspondiente.

</div>
</details>
</section>
