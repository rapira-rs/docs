---
title: "Laravel Rust frente a PHP: ¿es PHP el cuello de botella?"
date: 2026-12-02
description: "Ejecutamos el benchmark Chirper con Laravel Rust (con y sin Caddy), Symfony y Laravel PHP en Rapira VFS, Swoole y FrankenPHP."
author: Rapira Team
image: /blog/laravel-rust-benchmark/preview.jpg
imageDark: /blog/laravel-rust-benchmark/preview-dark.jpg
---

# Laravel Rust frente a PHP: ¿es PHP el cuello de botella?

Laravel publicó [Laravel for Rust](https://laravel.com/blog/introducing-laravel-for-rust) junto con un [benchmark de Chirper](https://laravel.com/blog/laravel-rust-benchmark) en una instancia de 1 vCPU. En ese benchmark, Laravel Rust alcanzó `1,774 RPS`, mientras que Laravel PHP con Octane y FrankenPHP alcanzó `97 RPS`. Esas cifras parecen una brecha de 18x entre Rust y PHP.

Después, [`ihxnnxs/laravel-symfony-benchmarking`](https://github.com/ihxnnxs/laravel-symfony-benchmarking) ([artículo](https://x.com/ihxnnxs/status/2127921376707166231)) añadió Symfony 8.2 con hidratación escalar de Doctrine en Swoole e igualó a Laravel Rust en el límite de `2,000 RPS` del script. Quisimos comprobar si PHP es realmente el cuello de botella y ver cómo se comporta Rapira con la misma carga. Ejecutamos las seis configuraciones en un mismo host y subimos el techo de la rampa a `5,000 RPS` para ver dónde se satura cada pila.

## Entorno de pruebas

Las seis configuraciones usaron el mismo esquema de MySQL 8.4 con 10 autores y 200 chirps. El script de `k6` mantuvo la mezcla de tráfico de [`laravel/laravel-framework-benchmarking-2026`](https://github.com/laravel/laravel-framework-benchmarking-2026). Las peticiones se repartieron en 50% feed principal (`GET /api/v1/chirps`), 20% página siguiente, 10% página anterior y 20% detalle (`GET /api/v1/chirps/{id}`). Cada respuesta debía superar las comprobaciones de esquema JSON, `Content-Encoding: gzip` y `Vary: Accept-Encoding`.

El benchmark oficial de Laravel ejecutó `chirper-laravel-rust serve` en Laravel Cloud, donde Cloudflare aplicaba gzip fuera del contenedor de 1 vCPU. Para conservar la comprobación de gzip de `k6` localmente en Docker, `ihxnnxs/laravel-symfony-benchmarking` colocó Caddy delante de `laravel-rust` (`caddy-laravel-rust`). Mantuvimos `caddy-laravel-rust` para coincidir con ese repositorio y añadimos `axum-laravel-rust` sobre `laravel-rust` `0.1.0` con gzip en proceso mediante `tower-http` y sin Caddy.

- **Host**: AMD Ryzen 9 9950X3D, Linux x86_64, Podman 6.2.0, `k6` 2.4.0 fijado a los núcleos 16 a 23 del host.
- **Contenedores**: un participante cada vez con `--cpus=1 --memory=4g` en una red bridge aislada, conectado a `mysql:8.4` con `--cpus=1 --memory=4g`.
- **Perfiles**: `steady60` (50 RPS durante 60 s), `ramp2k` (de 1 a 2,000 RPS en 180 s) y `ramp5k` (de 1 a 5,000 RPS en 180 s para los participantes que alcanzaron 1,800 RPS en `ramp2k`).
- **Puntuación**: el script original [`score.py`](https://github.com/ihxnnxs/laravel-symfony-benchmarking/blob/2c9c17e177f68c537047ca7507f46085f375c507/symfony-swoole/score.py) elige la mejor ventana de 10 segundos sin fallos en las rampas y la mejor ventana de 10 segundos en carga estable.

::: info Compilación de prueba de Rapira
Ambos participantes de Rapira usaron una compilación de desarrollo de `feat/app-vfs` (`217b0dd6`) enlazada con PHP `8.5.14-dev` ZTS (`pdo_mysql`, `mbstring`, OPcache). `rapira pack` empaquetó cada aplicación en un binario autónomo con VFS `/app` en memoria, y la imagen final no contenía ningún directorio `/app`. Ambos participantes de Rapira ejecutaron en [modo dispatcher](/es/docs/execution-modes) con compresión gzip nativa en Rust (`min_size = 1`, `gzip_level = 6`).
:::

| Participante | Pila y configuración | Tamaño de imagen |
| --- | --- | ---: |
| `rapira-symfony` | Symfony 8.2.0, Doctrine 3.8 (`scalar`), PHP 8.5.14-dev ZTS, JIT `64M`, 2 workers, `max_requests = 10000`, binario VFS (`14.94 MiB`) | 192 MB |
| `swoole-symfony` | Symfony 8.2.0, Doctrine 3.8 (`scalar`), PHP 8.5 NTS, JIT `64M`, Swoole 6.2.6 (`base`), 2 workers, 1 reactor, `max_requests = 10000` | 622 MB |
| `rapira-laravel` | Laravel 13.42.0, Octane 2.24.0, [`rapira/laravel`](/es/docs/frameworks/laravel) 0.1.1, PHP 8.5.14-dev ZTS, sin JIT, 4 workers, `max_requests = 500`, binario VFS (`18.09 MiB`) | 196 MB |
| `frankenphp-laravel` | Laravel 13.42.0, Octane 2.24.0, FrankenPHP, PHP 8.5, sin JIT, 4 workers, `max_requests = 500`, Caddy gzip | 691 MB |
| `axum-laravel-rust` | `laravel-rust` 0.1.0, MySQL (`DB_MAX_CONNECTIONS=20`), thin LTO, gzip en proceso `tower-http` (`SizeAbove(1)`), sin Caddy | 118 MB |
| `caddy-laravel-rust` | `laravel-rust` 0.1.0, MySQL (`DB_MAX_CONNECTIONS=20`), thin LTO, proxy Caddy gzip (configuración original de `ihxnnxs`) | 169 MB |

Igualamos el número de workers, `max_requests`, los ajustes de compresión y JIT entre cada participante de Rapira y su equivalente original. `rapira-symfony` igualó a `swoole-symfony`, y `rapira-laravel` igualó a `frankenphp-laravel`.

## Resultados

### Carga estable (`50 RPS`, 60 s)

Los seis participantes completaron el 100% de las peticiones sin errores a 50 RPS.

| Participante | p50 (ms) | p95 (ms) | p99 (ms) | Pico de RAM (MiB) |
| --- | ---: | ---: | ---: | ---: |
| `rapira-symfony` | 1.230 | 1.780 | 1.978 | 66.75 |
| `swoole-symfony` | 1.171 | 1.831 | 2.322 | 57.54 |
| `axum-laravel-rust` | 1.153 | 1.801 | 2.231 | 19.13 |
| `caddy-laravel-rust` | 1.353 | 2.043 | 2.211 | 39.68 |
| `rapira-laravel` | 6.707 | 8.405 | 9.733 | 117.78 |
| `frankenphp-laravel` | 6.846 | 8.945 | 11.024 | 125.41 |

### Rampa hasta `2,000 RPS` (180 s)

Cuatro participantes completaron el 100% de las peticiones con cero fallos y cero iteraciones descartadas. Ambos participantes con Laravel PHP se saturaron cerca de `190 RPS`.

| Participante | Mejor 10s RPS | p50 (ms) | p95 (ms) | p99 (ms) | Fallo HTTP total | Pico de RAM (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `rapira-symfony` | 1,944.0 | 0.807 | 1.221 | 1.714 | 0.00% | 65.80 |
| `swoole-symfony` | 1,944.0 | 0.782 | 1.577 | 2.139 | 0.00% | 58.10 |
| `axum-laravel-rust` | 1,944.0 | 1.074 | 1.785 | 3.120 | 0.00% | 18.66 |
| `caddy-laravel-rust` | 1,944.1 | 1.068 | 1.641 | 2.754 | 0.00% | 42.24 |
| `rapira-laravel` | 191.2 | 1,164.968 | 2,049.931 | 2,144.127 | 59.69% | 126.93 |
| `frankenphp-laravel` | 189.2 | 1,132.585 | 2,121.628 | 2,206.197 | 69.78% | 249.10 |

### Rampa de techo hasta `5,000 RPS` (180 s)

Llevamos a los cuatro participantes rápidos hasta `5,000 RPS` para medir dónde se satura cada uno en 1 vCPU.

| Participante | Mejor 10s RPS | Pico sin descartes | p50 / p95 / p99 en la mejor ventana (ms) | Fallo HTTP total | Pico de RAM (MiB) |
| --- | ---: | --- | --- | ---: | ---: |
| `swoole-symfony` | 3,430.0 | 3,193.7 RPS (p99 `4.46 ms`) | 392.81 / 550.45 / 2,009.49 | 0.05% (189 / 406,098) | 145.82 |
| `rapira-symfony` | 2,912.5 | 2,638.2 RPS (p99 `2.20 ms`) | 224.78 / 449.33 / 494.28 | 0.00% (0 / 371,582) | 93.85 |
| `axum-laravel-rust` | 2,638.4 | 2,638.4 RPS (p99 `12.10 ms`) | 1.25 / 4.38 / 12.10 | 0.00% (0 / 332,160) | 162.98 |
| `caddy-laravel-rust` | 2,082.6 | 2,082.6 RPS (p99 `14.15 ms`) | 1.07 / 5.10 / 14.15 | 0.00% (0 / 280,649) | 523.28 |

## Aprendizajes

- **El coste del ORM domina Laravel PHP**: tanto `rapira-laravel` (`191.2 RPS`) como `frankenphp-laravel` (`189.2 RPS`) llegaron al mismo límite de CPU. La hidratación de modelos de Eloquent, la conversión `toArray()` y tres consultas por página de feed consumen la mayor parte del tiempo de CPU. Cambiar de FrankenPHP a Rapira VFS redujo el pico de RAM en un 49% (`126.93` frente a `249.10 MiB`) y redujo los fallos en rampa (`59.69%` frente a `69.78%`). También redujo el tamaño de la imagen de `691 MB` a `196 MB`. Pasar de la pila `rapira-laravel` a la pila `rapira-symfony` (Symfony, hidratación escalar de Doctrine, JIT, 2 workers) aumentó el rendimiento en `15.2x` (`191.2` a `2,912.5 RPS`).
- **El coste del proxy Caddy dentro de 1 vCPU**: quitar Caddy y comprimir en proceso con `tower-http` elevó el pico de `laravel-rust` en un 27% (`2,082.6` a `2,638.4 RPS`). Redujo la RAM estable en un 52% (`39.68` a `19.13 MiB`) y el pico de RAM en `ramp5k` en un 69% (`523.28` a `162.98 MiB`). También redujo la imagen de `169 MB` a `118 MB`. Colocar un segundo proceso proxy dentro de un contenedor de 1 vCPU añade E/S de loopback y contención de CPU que distorsionan las pruebas de saturación.
- **Ambos servidores PHP con Symfony siguieron superando a `axum-laravel-rust` por encima de `2,000 RPS`**: incluso sin Caddy, `swoole-symfony` alcanzó `3,430.0 RPS` (`1.30x` `axum-laravel-rust`) y `rapira-symfony` alcanzó `2,912.5 RPS` (`1.10x` `axum-laravel-rust`). En la ventana sin descartes de `2,638 RPS`, `rapira-symfony` mantuvo `2.20 ms` de p99 frente a `12.10 ms` de p99 en `axum-laravel-rust`. `axum-laravel-rust` sigue usando el mismo patrón de tres consultas e hidratación de modelos que Laravel PHP, mientras que ambas configuraciones de Symfony usan dos consultas con join escalar.
- **`rapira-symfony` frente a `swoole-symfony`**: `swoole-symfony` logró un 18% más de rendimiento saturado (`3,430.0` frente a `2,912.5 RPS`) y menor RAM estable (`57.54` frente a `66.75 MiB`). Ambos ejecutaron un único hilo de E/S HTTP (`SWOOLE_REACTORS=1` frente al único shard `rapira-io-0` de Rapira bajo `--cpus=1`), por lo que la diferencia de techo refleja la sobrecarga de PHP ZTS frente a NTS. En `ramp2k`, `rapira-symfony` obtuvo las latencias p95 (`1.221 ms`) y p99 (`1.714 ms`) más bajas de los seis participantes. Bajo sobrecarga en `ramp5k`, `rapira-symfony` mantuvo `0.00%` de fallos HTTP y `494 ms` de p99 en su mejor ventana, mientras que `swoole-symfony` tuvo 189 fallos y `2,009 ms` de p99 en su mejor ventana. `rapira-symfony` también usó un 36% menos de pico de RAM (`93.85` frente a `145.82 MiB`) y generó una imagen de `192 MB` frente a `622 MB`.
- **Dónde lidera `axum-laravel-rust`**: `axum-laravel-rust` produjo la imagen más pequeña (`118 MB`) y la menor RAM en carga estable (`19.13 MiB`) y en `ramp2k` (`18.66 MiB`). Su latencia se mantiene baja en carga normal sin pools de workers de PHP ni memoria reservada para OPcache.
- **Límites de esta prueba**: usamos rampas de 3 minutos en lugar de la rampa original de 20 minutos. Podman rootless en este host no expuso `cpuset` en cgroup v2, por lo que los contenedores usaron cuotas CFS `--cpus=1` como en el `compose.yaml` original. Un único host local también tiene mucha menor latencia de red hacia MySQL que una base de datos gestionada en la nube.

## Conclusiones

1. **Perfila el framework antes de reescribir el lenguaje**: en esta API de 1 vCPU, PHP no era el cuello de botella. Pasar de la pila `rapira-laravel` a la pila `rapira-symfony` dentro de PHP produjo una mejora de `15.2x`. Cambiar el servidor de aplicaciones sobre el mismo código Eloquent redujo memoria y fallos, pero no los RPS brutos.
2. **Ajusta el número de consultas y la hidratación a cada endpoint**: los endpoints de listado con mucha lectura pagan un alto coste al hidratar grafos completos de entidades ORM en cada petición. Las proyecciones explícitas y los joins reducen tanto el trabajo de base de datos como la asignación de objetos.
3. **Compara entornos de ejecución por su comportamiento operativo completo**: el rendimiento en un techo concreto es solo un dato. La latencia de cola bajo carga, los errores bajo sobrecarga, la memoria pico y el tamaño de imagen importan en producción.

Consulta las guías de [Laravel](/es/docs/frameworks/laravel) y [Symfony](/es/docs/frameworks/symfony) para ejecutar tus aplicaciones en Rapira.
