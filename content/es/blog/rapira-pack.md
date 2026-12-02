---
title: "Empaqueta tu aplicación PHP en un único binario con rapira pack"
date: 2026-12-02
description: "Incrusta una aplicación PHP dentro del ejecutable de Rapira y sírvela desde un VFS /app en memoria, con cifras de benchmark y casos de uso prácticos."
author: Rapira Team
image: /blog/rapira-pack/preview.jpg
imageDark: /blog/rapira-pack/preview-dark.jpg
---

Desplegar una aplicación PHP suele implicar distribuir miles de archivos en `vendor/`, mantener las rutas alineadas entre la compilación y el tiempo de ejecución, y proteger el árbol de código contra escrituras accidentales. En Rapira 0.10, `rapira pack` incrusta tu directorio de aplicación, `rapira.toml` y un `php.ini` opcional dentro de una copia del ejecutable `rapira`. Ejecuta el binario de salida sin argumentos, y Rapira sirve la aplicación desde un sistema de archivos virtual (VFS) `/app` en memoria, sin extraer archivos al disco.

> [!NOTE]
> `rapira pack` requiere Rapira 0.10 o posterior y tiene como destino ELF de 64 bits (Linux) y Mach-O de 64 bits (macOS). El VFS `/app` en memoria requiere PHP 8.5 o posterior; en PHP 8.4, ejecuta el mismo binario con `--extract-dir` o `RAPIRA_EXTRACT_DIR`.

## Cómo funciona

Empaqueta un directorio de aplicación con un único comando y después ejecuta directamente el ejecutable resultante:

```bash
rapira pack . -o dist/my-app --php-ini php.ini
./dist/my-app
```

`rapira pack` archiva archivos regulares, directorios, permisos, fechas de modificación y enlaces simbólicos relativos dentro de la raíz de la aplicación con compresión Zstd y un resumen SHA-256 de la carga útil. En macOS, incrusta el paquete dentro de `__LINKEDIT` y escribe una firma SHA-256 ad hoc para que el binario se ejecute sin un paso adicional de firma.

Al arrancar, Rapira verifica la carga útil y monta el paquete en memoria en `/app`:

- **VFS del SAPI de PHP**: PHP lee `/app` mediante streams de archivos con hooks, `include` y `require`, `stat`, iteradores de directorio, `glob()`, `SplFileInfo` y `open_basedir`. Las rutas fuera de `/app` y otros esquemas de stream (`php://`, `phar://`, `http://`) pasan al sistema de archivos del host sin cambios.
- **Árbol de código de solo lectura**: Toda operación de escritura, cambio de metadatos o enlace dentro de `/app` falla con `EROFS`, y `is_writable()` devuelve `false`.
- **Servicio directo desde memoria**: Cuando `http.static.root` o `http.sendfile.root` apunta bajo `/app`, Rapira transmite bytes inmutables directamente desde la memoria del VFS sin llamadas al sistema de disco.
- **Listo para OPcache**: El modo VFS define `opcache.validate_timestamps = 0` de forma global y mezcla el hash del manifiesto del paquete en `zend_system_id`, de modo que las entradas de `opcache.file_cache` nunca colisionen entre versiones.

Si un entorno necesita archivos en disco, pasa `--extract-dir <DIR>` o define `RAPIRA_EXTRACT_DIR`. Rapira extrae el paquete de forma atómica en un directorio con el hash como nombre y lo reutiliza en arranques posteriores.

## Cifras de benchmark

Ya usamos binarios empaquetados con VFS `/app` en nuestro [benchmark Chirper de Laravel Rust frente a PHP](/es/blog/laravel-rust-benchmark/) (1 vCPU, MySQL 8.4, gzip activado) y en nuestros microbenchmarks del VFS en PHP 8.6.1-dev ZTS.

| Carga de trabajo | Medición | Contexto |
| --- | ---: | --- |
| Binario empaquetado / imagen de `rapira-symfony` | `14.94 MiB` / `192 MB` | Symfony 8.2 + Doctrine; `622 MB` en Swoole (`-69%` de tamaño de imagen) |
| Techo de `rapira-symfony` (`1 vCPU`) | `2,912.5 RPS` (`0.00%` de fallos) | `0.807 ms` p50 / `1.714 ms` p99 a `2,000 RPS`; `93.85 MiB` de pico de RAM |
| Binario empaquetado / imagen de `rapira-laravel` | `18.09 MiB` / `196 MB` | Laravel 13.42 + Octane; `691 MB` en FrankenPHP (`-72%` de tamaño de imagen) |
| Pico de RAM de `rapira-laravel` (`ramp2k`) | `126.93 MiB` | `-49%` frente a FrankenPHP (`249.10 MiB`) con el mismo código Laravel |
| `static-4k` (VFS `/app` frente a disco en caché) | `866,097 req/s` | `+12.8%` frente a caché en disco optimizada (`767,597 req/s`), `6.96 us/req` de CPU de E/S |
| Lecturas VFS de PHP (`read` / `stat` / `glob`) | `603k` / `464k` / `534k req/s` | Cero E/S de disco dentro del VFS `/app` |
| Latencia de arranque (mediana de 7 ejecuciones) | `39.64 ms` | VFS en memoria (`66.72 ms` con `--extract-dir` en frío, `17.07 ms` en caliente) |

Las tasas de compresión también son prácticas en árboles completos de frameworks: una aplicación Symfony 8.1 con 2,763 archivos (`10.4 MB` sin comprimir) se comprimió a `2.14 MB`, y un árbol de Laravel 13.44 de `74 MB` se comprimió a `14.3 MB`.

## Casos de uso

- **Contenedores Distroless mínimos**: Ejecuta Composer, precalienta las cachés del framework y llama a `rapira pack` en una etapa de compilación, y después copia un único ejecutable en `ghcr.io/rapira-rs/rapira:php8.6-distroless`. La imagen final no tiene ningún directorio `/app` y se ejecuta con `--read-only --tmpfs /tmp:rw,mode=1777`.
- **Despliegues de un único artefacto en VM y edge**: Distribuye un único binario firmado con un paquete SHA-256 verificado en lugar de sincronizar miles de archivos PHP y enlaces simbólicos entre hosts.
- **Código de producción inmutable**: Como `/app` rechaza todas las escrituras con `EROFS`, una petición comprometida no puede alterar los archivos fuente de PHP en disco, mientras que los registros, sesiones, cachés y subidas permanecen aislados en `/tmp` o en almacenes externos.
- **Servicios internos autónomos**: Empaqueta una API de Symfony, Laravel o PHP plano junto con su `rapira.toml` y `php.ini` para que cualquier operador la inicie con `./my-app`.

## Por qué usar `rapira pack`

- **Artefactos más pequeños y descargas más rápidas**: Zstd comprime los árboles de PHP y vendor en aproximadamente 5:1, y las imágenes Distroless eliminan las herramientas de shell y las capas de código fuente sin empaquetar.
- **Cero E/S de disco para las lecturas de la aplicación**: Los archivos estáticos, `Exchange::sendFile()` y las lecturas de scripts PHP provienen directamente de memoria inmutable.
- **Configuración aislada**: El `rapira.toml` y el `--php-ini` incrustados viajan con el binario, mientras que `PHPRC` sigue permitiendo a los operadores sobrescribir los ajustes de PHP en tiempo de ejecución.
- **Límites operativos claros**: El código permanece de solo lectura dentro de `/app`, mientras que las rutas con permiso de escritura (`http.uploads.dir`, `server.pidfile`, `/tmp`, cachés externas) siguen siendo explícitas.

Ten en cuenta que `rapira pack` incrusta tu aplicación en el binario `rapira` base y no incluye bibliotecas compartidas externas; cuando el binario base enlaza dinámicamente con `libphp.so`, ejecútalo junto con la biblioteca `libphp.so` correspondiente o dentro de la imagen de contenedor `ghcr.io/rapira-rs/rapira` correspondiente.

Consulta [`rapira-rs/rapira#351`](https://github.com/rapira-rs/rapira/pull/351) para ver los detalles de implementación, o lee la comparativa [Laravel Rust vs PHP](/es/blog/laravel-rust-benchmark/) para conocer la configuración completa de pruebas con binarios empaquetados.
