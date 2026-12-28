---
title: "I/O models: blocking, non-blocking, epoll and file descriptors"
description: "Reading a 20 MB file takes 7 seconds, and a few milliseconds once there is a buffer. From there: what a thread does while it waits, how epoll lets one thread watch thousands of connections, and choosing between Tomcat, WebFlux and virtual threads."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [io-model, epoll, file-descriptor, java-nio, page-cache, c10k]
---

> **Operating systems for backend engineers** series: [1. Kernel, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread) · [2. Virtual memory and the page cache](/en/posts/bo-nho-ao-page-cache-va-jvm) · **3. I/O models and epoll**

:::summary
Most of a request's time is spent waiting, so what decides how much a server can take is what its threads do while they wait. If your service mostly calls a database, write plain sequential code and turn on virtual threads. If you choose an event loop, make sure nothing ever blocks it, because one blocking call stops a thousand connections.
:::

::::sheet
### Where I/O time goes
**I/O** is exchanging data with the outside world (disk, network) through the kernel. Waiting on the device is thousands of times longer than the system call, so what matters is **what the thread does while it waits**.

- CPU: `top`, `vmstat 1` (columns `r`, `cs`)
- Memory: `free -m`, the OOM killer in `dmesg`
- Disk: `iostat -x 1` (`r_await`, `w_await`)
- Network: `ss -s`, `nstat` (retransmits)

### The five I/O models
A read has two phases: **waiting for data** to reach the kernel, then **copying** it to the app. The models differ in which phase blocks the thread; the first four are still synchronous.

| Model | Waiting for data | Example |
| --- | --- | --- |
| Blocking | Blocks | JDBC, `InputStream.read()` |
| Multiplexing | Blocks in `epoll_wait`, many fds | Netty, Nginx, Redis |
| Asynchronous | Neither phase blocks | `io_uring` |

### Why epoll wins
**Multiplexing** is one thread asking the kernel "which of these N sockets has data?". **`epoll`** registers fds once, and `epoll_wait` returns only ready fds: cost scales with ready fds, not the total.

```mermaid
flowchart TD
  A["epoll_ctl: register fds once"] --> B["epoll_wait: sleep"]
  B --> C["Kernel: sockets 7, 42 have data"]
  C --> D["Return only the ready fds"]
  D --> E["Handle them, wait again"]
  E --> B
```

### Tomcat, Netty and virtual threads
All three sit on epoll; they differ in which thread runs your code. Tomcat holds **8,192 connections** but handles only **200 requests** at once; virtual threads move that ceiling to the connection pool.

- Tomcat: worker pool, request 201 waits for a free worker
- Netty: handlers run on the event loop
- Event loop: one blocking call stalls the whole loop
- Virtual threads: the JDK registers the fd, parks, unparks

### Disk, fsync and file descriptors
A successful `write()` only means the data reached the **page cache**; durability needs **`fsync`** or replication. "Too many open files" is a low limit or an **fd leak**.

```java
// 20 MB: ~7 seconds, one system call per byte
new FileInputStream(f).read();
// ~10 ms: reads in blocks
new BufferedInputStream(new FileInputStream(f));
```

### Remember
- What matters is what the thread does while waiting.
- epoll returns only ready fds; cost scales with those.
- Write-heavy systems append: sequential is far faster.
- `write()` isn't durable until `fsync`.
### Interview points
- Is port 8080 capped at 65,535 connections? → No; the limits are fds, memory, threads.
- Request 201 on a 200-thread Tomcat? → Accepted, waits for a free worker.
- Power loss right after `write()`? → Data may be lost; it's only in page cache.
### Common mistakes
- Unbuffered `read()`: one system call per byte.
- Reading high `%wa` (iowait) as a busy CPU.
- Raising ulimit to "fix" a file descriptor leak.
::::

A service reads a 20 MB file and counts the bytes. The file is already in RAM because it was just written, and it still takes 7 seconds. A colleague changes two lines and it drops to about 10 ms.

```java
// Slow: each read() enters the kernel. 20 MB ~ 7 s
try (var in = new FileInputStream(path)) {
    int b;
    while ((b = in.read()) != -1) count++;
}

// Fast: read 64 KB blocks. 20 MB ~ 10 ms
try (var in = new BufferedInputStream(new FileInputStream(path), 64 * 1024)) {
    byte[] buf = new byte[64 * 1024];
    int n;
    while ((n = in.read(buf)) != -1) count += n;
}

// Simplest when you just move data
try (var in = Files.newInputStream(path)) { in.transferTo(out); }
```

`FileInputStream` keeps nothing for you. Every `read()` switches to the kernel, asks for one byte, and comes back. One trip takes less than a microsecond, but 20 MB is almost 21 million trips. Reading in 64 KB blocks leaves a few hundred. Writing with `write(int)` behaves the same way.

## A call is mostly waiting

That example is slow because it calls the kernel far too often. Networks and databases are the opposite: very few calls and very long waits. A round trip inside one datacenter takes 0.1 to 0.5 ms, and a query can take tens of milliseconds. During that time the CPU has nothing to do for this request.

The old way is to let the thread stand and wait. It is easy to write and easy to read, but every connection holds a thread, and real threads are limited. The second way is to keep asking "any data yet?", which burns CPU for nothing.

The third way hands the whole list to the kernel: here are 10,000 connections, call me when one of them has data. On Linux this is `epoll`. You register each connection once, and each time you ask you only get back the ones that are ready.

```mermaid
flowchart LR
    B["epoll_ctl ADD socket"] --> T["Interest set"]
    N["NIC receives a packet"] -->|"callback"| R["Ready list"]
    T -.-> R
    R -->|"epoll_wait"| L["Event loop handles ready fds"]
```

Its predecessors, `select` and `poll`, go through the whole list on every call, so with 10,000 connections and only 5 active, they still scan 10,000. Redis, Nginx and Netty are all built on `epoll`, and so is Tomcat these days.

## Which thread runs your code

With `epoll` in common, frameworks differ in the next step: once the data is there, who runs your code?

Tomcat gives it to a pool of 200 threads. It can hold 8,192 connections but handles only 200 requests at a time, and request 201 waits. For an ordinary CRUD service that is enough. It falls short when thousands of requests are waiting on a slow API at once.

Netty, and WebFlux on top of it, runs your code right on the few threads that watch the connections, called event loops. Very few threads hold a great many connections, which suits gateways and streaming. The condition is that nobody blocks. A 500 ms JDBC query there stops every connection on the same thread.

Virtual threads let you write the old way without holding a real thread while you wait. Turn them on with `spring.threads.virtual.enabled=true`. For a service that mostly calls a database and other HTTP APIs, this is my first choice. The ceiling of 200 is gone, and the next tight spot is the connection pool, where HikariCP defaults to 10 connections. That is a good thing, because the database needs protecting, as long as there is a maximum wait for getting a connection. Don't raise the pool to hundreds just because you now have many threads.

## Written doesn't mean on disk

There is one more kind of waiting that many people skip without knowing it. `write()` reports success once the data is in the kernel's RAM, called the page cache. It reaches the disk about 30 seconds later. If the app dies, that is fine; if the power goes out in between, the data is lost.

When you need to be sure, call `FileChannel.force(true)` and wait for the disk to answer. That wait is expensive, so databases put many transactions into one flush. Kafka chose another way and relies on copies on other machines, as described in [the Kafka post](https://steelreed.com/en/posts/kafka-vi-sao-nhanh-va-ben/). For temporary files and ordinary logs you don't need to do anything.

## Exercises

### Exercise 1: A WebFlux handler that calls JDBC

The AI wrote this handler and noted "it's reactive, so it scales". In production p99 jumps to several seconds while CPU sits at 15%. Where is the bug, how do you prove it, and how do you fix it?

```java
@GetMapping("/orders/{id}")
Mono<Order> get(@PathVariable long id) {
    Order o = jdbcTemplate.queryForObject("SELECT * FROM orders WHERE id = ?", mapper, id);
    return Mono.just(o);
}
```

::::deep[Solution to Exercise 1]
`Mono.just(o)` only wraps a result that already exists. The JDBC query above it runs right on the event loop and blocks it, so every connection on that thread waits too. CPU is low because everybody is waiting.

To prove it, add BlockHound to the tests; it throws as soon as a blocking call runs on a thread that mustn't block. Or make a fake database 500 ms slow and measure another endpoint that never touches the database: it gets slow as well.

The quick fix is to move the call elsewhere: `Mono.fromCallable(() -> jdbcTemplate.queryForObject(...)).subscribeOn(Schedulers.boundedElastic())`. If the whole service mostly calls the database, going back to Spring MVC with virtual threads is simpler. R2DBC works too, if the team is willing to write reactive code from top to bottom.
::::

### Exercise 2: `Too many open files` after three days

After 3 days the log fills with `java.io.IOException: Too many open files` and every new request fails. `ls /proc/<pid>/fd | wc -l` gives 65,536, exactly the limit. Most of them are sockets in `CLOSE_WAIT` to a partner's API. Someone suggests raising the limit. What do you do?

::::deep[Solution to Exercise 2]
Every open file and every open connection takes up a number called a file descriptor. `CLOSE_WAIT` means the partner has closed its side and ours hasn't called `close()`. Connections leak one at a time until the numbers run out. A higher limit only puts the incident off by a few days.

In the first 15 minutes, restart the instances one by one to give the numbers back, and put an alert on the `process_files_open_files` metric.

Then find the partner call that doesn't close its response, usually a missing try-with-resources or a body left unread after an error status. Share one HTTP client with a pool and timeouts, and don't create a new client for each call.
::::

## Useful phrases for interviews

- "The thread isn't burning CPU, it's parked waiting on I/O, so adding cores won't help."
- "An unbuffered read is one system call per byte, which is why buffering gives a hundredfold speed-up."
- "epoll's cost scales with the number of ready sockets, not the number of open ones."
- "Tomcat holds thousands of connections with one poller, but only processes as many requests as it has worker threads."
- "Never block the event loop; push blocking work onto a separate scheduler."
- "With virtual threads the ceiling moves from the thread pool to the database connection pool."
- "A successful `write()` only means the data reached the page cache; durability needs an fsync or replication."
- "If the fd count keeps climbing under steady load, it's a leak, and raising the ulimit just buys time."
