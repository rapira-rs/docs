---
title: Inicio rápido
description: Ejecuta una aplicación PHP en los modos Classic y Worker. Guarda los ajustes en rapira.toml.
---

Esta guía ejecuta un script PHP en modo Classic y luego lo convierte al modo Worker. Instala [Rapira](/es/docs/intro/installation) antes de empezar.

## Modo Classic

El modo Classic ejecuta cualquier aplicación PHP existente sin cambios en el código. Rapira vuelve a ejecutar el script de entrada en cada petición, como php-fpm.

Crea `public/index.php`:

```php
<?php
header('Content-Type: text/plain');
echo "Hello, " . ($_GET['name'] ?? 'anonymous') . "!\n";
echo "Method: {$_SERVER['REQUEST_METHOD']}\n";
```

Crea `rapira.toml` junto a `public/`. Establece `mode` en `"classic"` y apunta `entrypoint` al script de entrada:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "public/index.php"
mode = "classic"
```

Inicia el servidor:

```sh
rapira serve rapira.toml
```

Rapira escucha en `127.0.0.1:8000`. Envía una petición desde otra terminal:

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

Los hilos worker permanecen activos entre peticiones con un intérprete de PHP inicializado en cada hilo. El modo Classic borra el estado de la petición después de cada petición, incluidos variables, el autoloader y los objetos del framework.

## Modo Worker

El modo Worker inicializa el script una vez y procesa peticiones en un bucle. Rapira vuelve a rellenar las superglobales en cada petición y mantiene en funcionamiento `echo` y `header()`. Consulta [Modos de ejecución](/es/docs/execution-modes).

Crea `worker.php` en la raíz del proyecto:

```php
<?php

// Este valor permanece disponible en cada petición de este worker.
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

`\Rapira\handle_request()` espera una petición, ejecuta el handler y devuelve `true`. Devuelve `false` cuando el worker se detiene o reinicia la aplicación, lo que termina el bucle. Llama a `\Rapira\handle_request()` solo desde el bucle superior del script; llamarlo en otros modos lanza `Rapira\Exception\NotInWorkerModeError`.

Rapira proporciona `\Rapira\handle_request()` mediante su módulo PHP integrado, por lo que este ejemplo no necesita autoloader. Las aplicaciones con dependencias de Composer deben cargar `vendor/autoload.php` antes del bucle.

Detén el servidor Classic con `Ctrl-C`. Actualiza `rapira.toml` al modo Worker:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "worker.php"
mode = "worker"
```

Inicia Rapira de nuevo:

```sh
rapira serve rapira.toml
```

Envía la petición varias veces:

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

Cada hilo worker mantiene su propio contador mientras toma peticiones de la cola del pool. Por defecto, Rapira ajusta el número de workers a las CPU disponibles. Establece `workers = 1` en `[http.pool]` para ejecutar un único worker. Consulta [Modelo de procesos](/es/docs/process-model).

Los objetos creados antes del bucle `while` permanecen en memoria hasta que la aplicación se reinicia, incluidos el autoloader de Composer, el contenedor, las conexiones, las rutas y las plantillas. Solo se reinicia el estado de la petición en cada iteración.

> [!WARNING]
> Reinicia el estado de la petición que persiste en memoria, como propiedades estáticas, variables globales y transacciones abiertas. Consulta [Modo Worker](/es/docs/worker).

Llama a `rapira_finish_request()` para enviar la respuesta antes de que el handler termine el trabajo posterior a la respuesta. Consulta [Finalizar la respuesta antes de tiempo](/es/docs/http#finishing-the-response-early).

## Archivo de configuración

`rapira serve` acepta solo la ruta del archivo de configuración. Rapira rechaza claves desconocidas al arrancar. Consulta [Configuración](/es/docs/configuration) y [Línea de comandos](/es/docs/cli).

> [!NOTE]
> Las rutas relativas de `http.pool.entrypoint` se resuelven respecto al directorio que contiene `rapira.toml`, no respecto al directorio de trabajo actual.

## Parar el servidor

Pulsa `Ctrl-C` para detener el servidor limpiamente. En Linux y macOS, la primera señal `SIGINT` o `SIGTERM` (y en Windows, `Ctrl-C` o `Ctrl-Break`) cierra las escuchas, drena las conexiones abiertas y detiene PHP. Pulsar `Ctrl-C` una segunda vez fuerza una salida inmediata con código `130`. Consulta [Señales](/es/docs/process-model#signals).

## Próximos pasos

- [Modo Worker](/es/docs/worker): contrato del bucle persistente, limpieza de estado y reciclaje de la aplicación.
- [Modo Dispatcher](/es/docs/dispatcher): respuestas en streaming, subidas y `sendFile()`.
- [Frameworks](/es/docs/frameworks/): guías de integración para Symfony, Laravel y Yii3.
