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
### I/O wait time and Linux commands to measure it
I/O is reading and writing disk or network data through the kernel. The wait usually takes far longer than a system call.

- CPU: `top`, `vmstat 1` (columns `r`, `cs`)
- Memory: `free -m`, the OOM killer in `dmesg`
- Disk: `iostat -x 1` (`r_await`, `w_await`)
- Network: `ss -s`, `nstat` (retransmits)

### Blocking I/O, multiplexing and asynchronous I/O
A read waits for data to reach the kernel, then copies it to the app. The models differ in which step blocks the thread. Blocking and multiplexing are both synchronous.

| Model | Waiting for data | Example |
| --- | --- | --- |
| Blocking | Blocks | JDBC, `InputStream.read()` |
| Multiplexing | Blocks in `epoll_wait`, many fds | Netty, Nginx, Redis |
| Asynchronous | Neither step blocks | `io_uring` |

### I/O multiplexing with epoll
**I/O multiplexing** lets one thread watch many sockets at once. With **epoll**, each file descriptor (fd) is registered once and `epoll_wait` returns only the ready ones, so nothing scans the whole list.

```mermaid
flowchart TD
  A["epoll_ctl: register fds once"] --> B["epoll_wait: sleep"]
  B --> C["Kernel: sockets 7, 42 have data"]
  C --> D["Return only the ready fds"]
  D --> E["Handle them, wait again"]
  E --> B
```

### Which thread runs code in Tomcat, Netty and virtual threads
On Linux all three use epoll but run your code on different threads. By default Tomcat holds 8,192 connections but handles only 200 requests at once. With virtual threads, the next limit is the connection pool.

- Tomcat: code runs on a worker pool, request 201 waits
- Netty: handlers run directly on the event loop
- One blocking call on an event loop makes all its connections wait
- Virtual threads: free the real thread during network waits

### Page cache, fsync and the Too many open files error
A successful `write()` only means the data reached the **page cache** in RAM; call **fsync** to be sure it is on disk. "Too many open files" means a low limit or files and connections left open.

```java
// 20 MB: ~7 seconds, one system call per byte
new FileInputStream(f).read();
// ~10 ms: reads in blocks
new BufferedInputStream(new FileInputStream(f));
```

### Remember
- Capacity depends on what threads do while they wait.
- epoll returns only the fds that are ready.
- Write-heavy systems usually append, which is faster than random writes.
- Data from `write()` is only sure to be on disk after `fsync`.
### Interview points
- Is port 8080 capped at 65,535 connections? → No, the limits are fds, memory and threads.
- What happens to request 201 on a 200-thread Tomcat? → It is accepted and waits for a free worker.
- Is data safe if power fails right after `write()`? → Not always, it may only be in the page cache.
### Common mistakes
- Calling `read()` without a buffer, one system call per byte.
- Seeing high `%wa` (iowait) and assuming the CPU is busy.
- Raising ulimit to "fix" a file descriptor leak.
::::

A service reads a 20 MB file and counts the bytes. The file is already in RAM, yet this takes 7 seconds. A colleague changes two lines and it drops to about 10 ms.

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

With `FileInputStream`, every `read()` is a trip into the kernel for one byte. Each takes under a microsecond, but 20 MB means almost 21 million of them. Reading 64 KB blocks takes only a few hundred. `write(int)` behaves the same way.

## Blocking I/O, non-blocking I/O and epoll

**With networks and databases, a program makes few calls and waits long. `epoll` takes the whole list of connections and reports only the ready ones.**

A round trip inside one datacenter takes 0.1 to 0.5 ms, and a query can take tens of ms. The CPU has nothing to do for this request meanwhile.

```mermaid
flowchart LR
    B["epoll_ctl ADD socket"] --> T["Interest set"]
    N["NIC receives a packet"] -->|"callback"| R["Ready list"]
    T -.-> R
    R -->|"epoll_wait"| L["Event loop handles ready fds"]
```

| Way of waiting | What it does | Trade-off |
| --- | --- | --- |
| Blocking | The thread stands and waits | Easy to write, but each connection holds a thread, and real threads are limited |
| Non-blocking | Keeps asking "any data yet?" | Wastes CPU |
| `select`, `poll` | Hand the kernel a list, which is checked in full on every call | With 10,000 connections and only 5 ready, it still goes through 10,000 |
| `epoll` (Linux) | Register each connection once, and each call returns only the ready ones | |

On Linux, Redis, Nginx, Netty and today's Tomcat all use `epoll`.

## Which thread runs code in Tomcat, Netty and virtual threads

**These frameworks all use `epoll`. They differ in which thread runs your code once data has arrived.**

| Type | Thread that runs your code | Good for | Limit |
| --- | --- | --- | --- |
| Tomcat | A pool of 200 threads | Ordinary CRUD services | Holds 8,192 connections but handles 200 requests at a time. Falls short when thousands wait on a slow API |
| Netty, WebFlux | The few threads watching connections (event loops) | Gateways, streaming | Code must not block the thread: one 500 ms JDBC query makes every connection on it wait |
| Virtual threads | Written like blocking code, without holding a real thread while waiting | Services that mostly call databases and HTTP | The connection pool, 10 connections by default in HikariCP |

For a service that mostly calls databases and HTTP, I choose virtual threads first, turned on with `spring.threads.virtual.enabled=true`.

A small connection pool keeps the database from being overloaded, as long as you set a maximum wait for getting a connection. Don't raise it to hundreds just because you now have many threads.

## The page cache and fsync when writing files

**`write()` reports success when the data has only reached the kernel's RAM (the page cache). It reaches the disk about 30 seconds later.**

| What happens in the meantime | The data |
| --- | --- |
| Only the app dies | Still there |
| The power goes out | Lost |

When you need to be sure, call `FileChannel.force(true)` and wait for the disk to answer. That wait is expensive, so:

- Databases put many transactions into one flush.
- Kafka relies on copies on other machines, as described in [the Kafka post](https://steelreed.com/en/posts/kafka-vi-sao-nhanh-va-ben/).
- Temporary files and ordinary logs need nothing.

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
`Mono.just(o)` only wraps a result that already exists. The JDBC query above it runs right on the event loop and blocks it, so every connection on that thread waits too. CPU is low because the threads are all waiting.

To prove it, add BlockHound to the tests; it throws as soon as a blocking call runs on a thread that mustn't block. Or make a fake database 500 ms slow and measure another endpoint that never touches the database: it gets slow as well.

The quick fix is to move the JDBC call to another thread pool: `Mono.fromCallable(() -> jdbcTemplate.queryForObject(...)).subscribeOn(Schedulers.boundedElastic())`. If the whole service mostly calls the database, going back to Spring MVC with virtual threads is simpler. R2DBC works too, if the team is willing to write reactive code from top to bottom.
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
