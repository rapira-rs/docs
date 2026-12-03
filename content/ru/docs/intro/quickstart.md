---
title: Быстрый старт
description: Запуск PHP-приложения в режимах Classic и Worker. Хранение настроек в rapira.toml.
---

Это руководство запускает PHP-скрипт в режиме Classic, а затем переводит его в режим Worker. Перед началом установите [Rapira](/ru/docs/intro/installation/).

## Режим Classic

Режим Classic запускает любое существующее PHP-приложение без изменения кода. Rapira каждый раз заново запускает входной скрипт, как php-fpm.

Создайте `public/index.php`:

```php
<?php
header('Content-Type: text/plain');
echo "Hello, " . ($_GET['name'] ?? 'anonymous') . "!\n";
echo "Method: {$_SERVER['REQUEST_METHOD']}\n";
```

Создайте `rapira.toml` рядом с каталогом `public/`. Установите `mode` в `"classic"` и укажите `entrypoint` на входной скрипт:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "public/index.php"
mode = "classic"
```

Запустите сервер:

```sh
rapira serve rapira.toml
```

Rapira открывает порт `127.0.0.1:8000`. Отправьте запрос из другого терминала:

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

Потоки-воркеры остаются активными между запросами с инициализированным интерпретатором PHP в каждом потоке. Режим Classic очищает состояние запроса после каждого запроса, включая переменные, автозагрузчик и объекты фреймворка.

## Режим Worker

Режим Worker инициализирует скрипт один раз и обрабатывает запросы в цикле. Rapira заново заполняет суперглобальные переменные для каждого запроса, а `echo` и `header()` продолжают работать. См. [Режимы выполнения](/ru/docs/execution-modes/).

Создайте `worker.php` в корне проекта:

```php
<?php

// Это значение остаётся доступным для каждого запроса в этом воркере.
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

`\Rapira\handle_request()` ожидает запрос, запускает обработчик и возвращает `true`. Функция возвращает `false` при остановке воркера или перезапуске приложения, завершая цикл. Вызывайте `\Rapira\handle_request()` только в цикле верхнего уровня скрипта; вызов в других режимах выбрасывает `Rapira\Exception\NotInWorkerModeError`.

Rapira предоставляет `\Rapira\handle_request()` через встроенный модуль PHP, поэтому этому примеру не нужен автозагрузчик. Приложения с зависимостями Composer должны загрузить `vendor/autoload.php` перед циклом.

Остановите сервер Classic нажатием `Ctrl-C`. Обновите `rapira.toml` для режима Worker:

```toml
[http]
listen = "127.0.0.1:8000"

[http.pool]
entrypoint = "worker.php"
mode = "worker"
```

Снова запустите Rapira:

```sh
rapira serve rapira.toml
```

Отправьте запрос несколько раз:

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

Каждый поток-воркер ведёт собственный счётчик, забирая запросы из очереди пула. По умолчанию Rapira выбирает число воркеров по количеству доступных CPU. Задайте `workers = 1` в `[http.pool]`, чтобы запустить один воркер. См. [Модель процессов](/ru/docs/process-model/).

Объекты, созданные до цикла `while`, остаются в памяти до перезапуска приложения, включая автозагрузчик Composer, контейнер, соединения, маршруты и шаблоны. На каждой итерации сбрасывается только состояние запроса.

> [!WARNING]
> Сбрасывайте состояние запроса, которое сохраняется в памяти, включая статические свойства, глобальные переменные и открытые транзакции. См. [Режим Worker](/ru/docs/worker/).

Вызовите `rapira_finish_request()`, чтобы отправить ответ клиенту до того, как обработчик завершит фоновые действия после ответа. См. [Раннее завершение ответа](/ru/docs/http/#finishing-the-response-early).

## Файл конфигурации

`rapira serve` принимает только путь к файлу конфигурации. Rapira отклоняет неизвестные ключи при запуске. См. [Конфигурация](/ru/docs/configuration/) и [Командная строка](/ru/docs/cli/).

> [!NOTE]
> Относительные пути `http.pool.entrypoint` разрешаются относительно каталога, в котором находится `rapira.toml`, а не текущего рабочего каталога.

## Остановка сервера

Нажмите `Ctrl-C`, чтобы корректно остановить сервер. На Linux и macOS первый `SIGINT` или `SIGTERM` (а на Windows `Ctrl-C` или `Ctrl-Break`) закрывает слушатели, завершает открытые соединения и останавливает PHP. Повторное нажатие `Ctrl-C` вызывает немедленный выход с кодом `130`. См. [Сигналы](/ru/docs/process-model/#signals).

## Что дальше

- [Режим Worker](/ru/docs/worker/): резидентный цикл, очистка состояния и перезапуск приложения.
- [Режим Dispatcher](/ru/docs/dispatcher/): потоковые ответы, загрузки и `sendFile()`.
- [Фреймворки](/ru/docs/frameworks/): руководства по интеграции для Symfony, Laravel и Yii3.
