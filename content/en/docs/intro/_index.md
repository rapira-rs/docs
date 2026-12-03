---
title: What is Rapira?
description: Rapira is a PHP application server written in Rust. It supports Classic, Worker, and Dispatcher modes.
aliases: ["/docs/"]
---

The RoadRunner maintainers design and implement Rapira, a PHP application server written in Rust. One server process runs HTTP and [gRPC](/docs/grpc) pools of embedded thread-safe (ZTS) PHP worker threads. Each protocol has its own listener, queue, and worker pool.

## HTTP

Rapira includes an HTTP server built on [hyper](https://hyper.rs) using dedicated single-threaded I/O shards. It accepts plain HTTP/1.1 and HTTP/1.0 connections and does not terminate TLS. Put a [TLS termination proxy](/docs/deployment) in front of Rapira to handle HTTPS.

Rapira supports three [PHP execution modes](/docs/execution-modes). Each worker thread handles one request at a time in every mode:

- **Classic:** Rapira runs the entry script in a fresh PHP request each time, like php-fpm.
- **Worker:** Rapira initializes the application once and loops over requests while refilling PHP superglobals.
- **Dispatcher:** Rapira initializes the application once and delivers each request as an object through a PHP API call.

## gRPC

Rapira serves gRPC, gRPC-Web, and Connect calls on one listener. PHP receives and returns binary protobuf messages through a Dispatcher pool. The server loads service schemas from a binary descriptor set before workers start.

HTTP and gRPC can run together in one server with separate entry scripts. See [gRPC](/docs/grpc) for setup and client examples.

## Metrics and health checks

An optional `[observability]` section starts a separate non-PHP listener thread. `[observability.metrics]` enables Prometheus metrics at `/metrics`. `[observability.probes]` enables `/livez` and `/readyz` health probes. See [Metrics and health checks](/docs/observability).
