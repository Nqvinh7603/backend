---
title: "I/O models: blocking, non-blocking, epoll and file descriptors"
description: "How I/O works from the system call down to DMA and interrupts, the four bottleneck groups and how to measure them, the five Unix I/O models, select/poll/epoll, Java NIO, Tomcat, Netty, virtual threads, sequential vs random disk I/O, fsync, and Too many open files."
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
```mermaid
flowchart LR
    B["epoll_ctl ADD socket"] --> T["Interest set"]
    N["NIC receives a packet"] -->|"callback"| R["Ready list"]
    T -.-> R
    R -->|"epoll_wait"| L["Event loop handles ready fds"]
```

- Waiting on devices takes thousands of times longer than a system call; what matters is **what the thread does while waiting**.
- `epoll` registers each fd once and `epoll_wait` returns only ready fds: cost follows the number of ready fds, not the total.
- Tomcat holds 8,192 connections but handles only 200 requests at once; virtual threads move that limit to the connection pool.
- An event loop serves many connections with few threads, but one blocking call stalls the whole loop.
- A successful `write()` only means the data reached the page cache; durability needs `fsync` or replication.

**Read on if:** you're choosing between Tomcat, WebFlux and virtual threads, or have hit `Too many open files`.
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

## 1. The problem

A service reads a 20 MB file byte by byte with `FileInputStream.read()` in **7 seconds**, though the file is already in the page cache; reading 64 KB blocks takes **10 ms**. In the same service, a WebFlux handler calls JDBC: p99 jumps to several seconds while CPU sits at 15%.

## 2. Key idea

A system call costs under one to a few µs; a random HDD read is 5–10 ms, a datacenter round trip 0.1–0.5 ms. Most of a request's time is **waiting**, so how you wait decides whether a server handles 200 or 50,000 connections.

A network read has two phases: waiting for data to reach the kernel, then copying it to the application. The models differ in which phase blocks the thread.

| Model | Waiting phase | Example |
| --- | --- | --- |
| Blocking | blocks the thread | `InputStream.read()`, JDBC |
| Non-blocking | returns `EAGAIN` at once, you ask again | sockets with `O_NONBLOCK` |
| Multiplexing | one thread waits on **many** fds in `epoll_wait` | Java NIO, Netty, Nginx, Redis |
| Signal-driven | the kernel sends `SIGIO` when data is ready; the copy still blocks | rare, mostly UDP |
| Asynchronous | the kernel notifies after copying | `io_uring`, Windows IOCP |

`select` and `poll` scan all N fds every time (O(N)); **epoll** registers once with `epoll_ctl` and returns only ready fds. macOS uses `kqueue`.

### 2.1 Tomcat, Netty or virtual threads?

All three sit on epoll; they differ in which thread runs your code.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Tomcat NIO, 200-worker pool | CRUD services, familiar blocking code | thousands of requests waiting on slow I/O at once |
| Netty, WebFlux (event loop) | gateways, streaming, long-lived connections | handlers calling JDBC, `block()`, reading large files |
| Virtual threads (`spring.threads.virtual.enabled=true`) | blocking code, many requests waiting on DB or HTTP | pure CPU work |

With virtual threads, the 200-worker limit moves to the connection pool (HikariCP defaults to 10): back-pressure in the right place, as long as acquiring a connection has a timeout.

## 3. In Java

Without a buffer, every byte is a system call.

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

Writing is the same: an unbuffered `OutputStream.write(int)` is a syscall per byte. Other languages: Go uses `bufio.Reader`; Node.js streams already read in chunks.

::::deep[File descriptors, connection limits and fsync]
- Every socket, file and pipe is a **file descriptor**. The soft `ulimit -n` is often 1024 in a shell; systemd uses `LimitNOFILE`. HotSpot raises the soft limit to the hard limit at startup by default, so for a JVM the number to watch is usually the hard limit. Count with `ls /proc/<pid>/fd | wc -l`.
- An idle TCP connection costs a few to a few tens of KB; with classic Java, threads run out before connections do.
- `write()` copies into the page cache, marks it dirty and returns; the kernel flushes about 30 seconds later. Power loss before then loses data that was "written successfully". `FileChannel.force(true)` forces it to disk; databases batch many transactions into one fsync (**group commit**).
- Sequential reads beat random ones by hundreds of times on HDD and tens of times on NVMe at queue depth one: that's why Kafka, WALs and redo logs append.
- High `%wa` (iowait) means the CPU is **idle** while I/O waits, not busy; `%util` near 100% on NVMe isn't necessarily saturation, look at `await` and `aqu-sz`.
::::

## 4. Working with AI

**Hand to AI:** converting I/O code to buffers, BlockHound tests catching blocking calls on event loops.

**Check in AI-written code:**

- [ ] No byte-by-byte `read()` or `write(int)` on unbuffered streams.
- [ ] WebFlux handlers don't call JDBC, `Thread.sleep` or `block()`; blocking work goes to `Schedulers.boundedElastic()`.
- [ ] Streams, sockets and files are closed with try-with-resources.
- [ ] With virtual threads on, the connection pool has an acquisition timeout.
- [ ] Data that must be durable calls `force(true)` or relies on replication deliberately.

## 5. Exercises

### Exercise 1: Review a WebFlux handler

The AI wrote the handler below, saying "it's reactive, so it scales". Find the bug, show how to prove it, fix it.

```java
@GetMapping("/orders/{id}")
Mono<Order> get(@PathVariable long id) {
    Order o = jdbcTemplate.queryForObject("SELECT * FROM orders WHERE id = ?", mapper, id);
    return Mono.just(o);
}
```

::::deep[Solution to Exercise 1]
JDBC is blocking: the query runs right on a Netty event loop. Each loop serves thousands of connections, so one 500 ms query stalls **every** connection on that loop. The signature: p99 spikes, CPU stays low.

Proof: BlockHound in tests throws as soon as a blocking call runs on a non-blocking thread; or load test with a fake 500 ms DB and compare p99 of another endpoint in the same service.

Fix: `Mono.fromCallable(() -> jdbcTemplate.queryForObject(...)).subscribeOn(Schedulers.boundedElastic())`; better, use R2DBC, or move the service to Spring MVC + virtual threads if it's mostly DB calls.
::::

### Exercise 2: Read a `Too many open files` incident

After 3 days a service logs `java.io.IOException: Too many open files` and every new request fails. `ls /proc/<pid>/fd | wc -l` shows 65,536, exactly the hard limit; most are sockets in `CLOSE_WAIT` to a partner API. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** `CLOSE_WAIT` means the partner closed the connection but **our side never called `close()`**: responses aren't fully read or streams aren't closed, so sockets leak until fds run out. Raising `ulimit` only delays the crash.
- **15 minutes:** rolling-restart instances to free fds; add an alert on fd count.
- **Root fix:** find the partner calls that don't close responses (missing try-with-resources, body not consumed); use one shared HTTP client with a connection pool and timeouts; track `process_files_open_files` in metrics.
::::

## Summary

- Most of a request's time is waiting; how you wait decides how many connections you can hold.
- epoll returns only ready fds; Netty, Tomcat NIO and virtual threads all build on it.
- Never block an event loop; JDBC in WebFlux stalls the whole loop.
- Always buffer reads and writes; unbuffered means a syscall per byte.
- `write()` only reaches the page cache; durability needs `fsync` or replication.

Read more: [ExecutorService, thread pools and virtual threads](/en/posts/executorservice-va-virtual-thread).

## Useful phrases for interviews

- "The thread isn't burning CPU, it's parked waiting on I/O, so adding cores won't help."
- "An unbuffered read is one system call per byte, which is why buffering gives a hundredfold speed-up."
- "epoll's cost scales with the number of ready sockets, not the number of open ones."
- "Tomcat holds thousands of connections with one poller, but only processes as many requests as it has worker threads."
- "Never block the event loop; push blocking work onto a separate scheduler."
- "With virtual threads the ceiling moves from the thread pool to the database connection pool."
- "A successful `write()` only means the data reached the page cache; durability needs an fsync or replication."
- "If the fd count keeps climbing under steady load, it's a leak, and raising the ulimit just buys time."
