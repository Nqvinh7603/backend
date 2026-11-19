---
title: "I/O models: blocking, non-blocking, epoll and file descriptors"
description: "How I/O works from the system call down to DMA and interrupts, the four bottleneck groups and how to measure them, the five Unix I/O models, select/poll/epoll, Java NIO, Tomcat, Netty, virtual threads, sequential vs random disk I/O, fsync, and Too many open files."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [io-model, epoll, file-descriptor, java-nio, page-cache, c10k]
---

> **Operating systems for backend engineers** series: [1. Kernel, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread) · [2. Virtual memory and the page cache](/en/posts/bo-nho-ao-page-cache-va-jvm) · **3. I/O models and epoll** · [4. File systems and the shell](/en/posts/linux-file-system-va-shell)

Most of a backend request's life is spent waiting for the database, Redis, another API or the disk. *How* your program waits decides whether a server handles 200 connections or 50,000. After this post you can explain epoll, Tomcat, Netty, virtual threads, fsync and "Too many open files". Read [part 1](/en/posts/he-dieu-hanh-kernel-process-thread) (system calls, context switches) and [part 2](/en/posts/bo-nho-ao-page-cache-va-jvm) (the page cache) first.

:::summary
- Waiting for a device takes thousands of times longer than a system call; what matters is what the thread does while it waits.
- Five models: blocking, non-blocking, multiplexing, signal-driven, async. The first four are still synchronous.
- `epoll` registers an fd once and `epoll_wait` returns only ready fds: cost scales with ready fds, not total fds.
- Tomcat holds 8,192 connections but processes only 200 requests at once; virtual threads move that ceiling to the connection pool.
- A successful `write()` only means the data reached the page cache; durability needs `fsync` or replication.
- Trade-off: an event loop serves many connections with few threads, but one blocking call stalls the whole loop.
- Trap #1: an unbuffered `read()` is one system call per byte (20 MB: 7 seconds versus 10 ms).

**Picture it:** blocking is one waiter per table standing by until the food is ready; epoll is one waiter watching a board of lights and going to whichever table lights up.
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


## 1. The layers an I/O operation goes through

**Key idea:** I/O means exchanging data with the outside world (disks, the network, peripherals) through the kernel. The expensive part is not the system call but waiting for the device.

Reading or writing RAM is **not** I/O, because the CPU accesses memory directly. A read goes through six steps:

1. The application needs data, say `in.read(buf)`.
2. The library issues a system call (`read`, `recv`) and the CPU switches to kernel mode.
3. The kernel tells the device what to do through its driver.
4. The data lands in RAM via **DMA** (Direct Memory Access): the device controller copies it itself, so the CPU doesn't move bytes one by one.
5. When it's done, the device raises an **interrupt** (a hardware signal); the kernel wakes up the waiting thread.
6. The kernel copies the data from its own buffer into the application's buffer and the system call returns.

```mermaid
sequenceDiagram
    participant App as Application thread
    participant K as Kernel
    participant D as Device
    App->>K: read() - enters kernel mode
    K->>D: command via the driver
    Note over App,K: thread waits, CPU runs other work
    D-->>K: DMA into RAM, then an interrupt
    K-->>App: copy into app buffer, read() returns
```

A system call costs well under a microsecond to a few microseconds; waiting for the device takes thousands of times longer: a random HDD read takes 5–10 ms, a round trip inside a datacenter 0.1–0.5 ms. The question for the rest of the post is: **what is your thread doing while it waits?**

## 2. Four groups of bottlenecks and how to measure them

**Key idea:** bottlenecks fall into CPU, memory, disk or network; measure with each group's tools before guessing.

| Group | Typical causes | Measure with (Linux) |
|---|---|---|
| CPU | heavy computation, GC, too many context switches | `top`, `vmstat 1` (columns `r`, `cs`), `pidstat -w 1` |
| Memory | not enough RAM, swapping | `free -m`, `vmstat 1` (`si`, `so`), `dmesg` for the OOM killer |
| Disk | IOPS, random I/O, fragmentation | `iostat -x 1` (`r_await`, `w_await`, `aqu-sz`) |
| Network | bandwidth, I/O model, connections | `ss -s`, `ss -tan`, `sar -n DEV 1`, `nstat` (retransmits) |

::::deep[Reading iowait, %util and thread dumps correctly]
On the JVM, add a thread dump (`jcmd <pid> Thread.print`): 180 of 200 threads parked in `NioSocketImpl.read` means you are waiting on a dependency.

:::pitfall[High `%wa` (iowait) does not mean the CPU is busy]{level=mid}
In `top`/`vmstat`, `wa` is the share of time the CPU was **idle** while some I/O was outstanding. It tells you "someone is waiting on the disk", not that the CPU is used up. Likewise, `%util` in `iostat` close to 100% on an SSD or NVMe drive doesn't prove saturation, because those devices serve many requests in parallel; look at `await` and `aqu-sz` instead.
:::
::::

## 3. The five Unix I/O models

**Key idea:** a network read has two phases: waiting for data to reach the kernel, then copying it into the application. The I/O models differ in which phase blocks the thread.

| Model | Phase 1: waiting for data | Phase 2: copy | Example |
|---|---|---|---|
| Blocking | blocks | blocks | `InputStream.read()`, JDBC |
| Non-blocking | returns `EAGAIN` at once, you poll again | blocks (briefly) | socket with `O_NONBLOCK` |
| Multiplexing | blocks in `select`/`poll`/`epoll_wait` for **many** fds | blocks (briefly) | Java NIO, Netty, Nginx, Redis |
| Signal-driven | kernel sends `SIGIO` | blocks (briefly) | rarely used |
| Asynchronous | doesn't block | doesn't block, kernel notifies after copying | `io_uring`, Windows IOCP |

The first four are all **synchronous** in POSIX terms: during the copy the thread still waits. The slides draw "synchronous non-blocking" and "asynchronous"; keep the two words apart:

- **Non-blocking**: the call returns immediately, possibly with "nothing yet".
- **Asynchronous**: the result arrives later through a callback or a completion queue (a queue of "done" notices).

:::tradeoff[Blocking, event loop, async I/O or virtual threads]{level=senior}
- **Blocking, one thread per connection**: sequential code, easy to debug, meaningful stack traces. Every waiting connection holds a platform thread (~1 MB of virtual stack plus context switches), so a few thousand is the ceiling.
- **Non-blocking + multiplexing (event loop)**: a handful of threads serve tens of thousands of connections. The price is callback/reactive code that is hard to read, and one accidental blocking call stalls the whole loop.
- **True async (io_uring, IOCP)**: the fewest system calls, a good fit for storage engines and proxies; the JDK doesn't use io_uring yet.
- **Virtual threads (Java 21)**: blocking-style code, multiplexing underneath. For CRUD services calling a database and HTTP APIs it's usually the best balance today.
:::

## 4. The two Java snippets in the slides

**Key idea:** both slide examples are wrong: the "blocking" one costs a system call per byte, the "non-blocking" one is an async API stuck in a busy-wait.

The slides illustrate blocking I/O with a `FileInputStream` loop:

```java
while ((content = fis.read()) != -1) {
    System.out.print((char) content);
}
```

The bigger problem than blocking: there's no buffer, so **every byte is a system call**. On top of that, casting a byte to `char` is wrong for UTF-8, and there's no try-with-resources. Exercise 1 measures the damage.

:::pitfall[An unbuffered `InputStream.read()` costs one system call per byte]{level=mid}
`FileInputStream.read()` and `read()` on a socket stream have no Java-side buffer: every call goes into the kernel. Reading a 20 MB file this way takes about 7 seconds even when the file is already in the page cache; reading 64 KB chunks takes about 10 ms. Always wrap with `BufferedInputStream`/`BufferedReader`, or use `Files.readAllBytes`, `Files.newBufferedReader` or `transferTo`. The same goes for writes: `OutputStream.write(int)` is unbuffered.
:::

::::deep[The slides' AsynchronousFileChannel snippet and why files have no non-blocking mode]
The slides illustrate non-blocking I/O with `AsynchronousFileChannel`:

```java
Future<Integer> result = fileChannel.read(buffer, 0);
while (!result.isDone()) {
    System.out.println("Doing something else while reading...");
}
```

Three corrections:

- This is an **async API returning a `Future`**, not non-blocking I/O.
- The `while` loop is a **busy-wait** (a loop that keeps asking): it burns a whole core and prints thousands of lines, each one another system call. If you have other work, do it and then call `result.get()`, or pass a `CompletionHandler`.
- On Linux and macOS, `AsynchronousFileChannel` is **emulated** with a thread pool running blocking `pread` calls; only Windows uses real overlapped I/O.

:::pitfall[Regular files have no non-blocking I/O on Linux]{level=senior}
`O_NONBLOCK` has no effect on regular files: `read()` still blocks if the data isn't in the page cache. `select`/`poll` always report a regular file as ready, and `epoll_ctl` rejects it with `EPERM`, which is why a Java NIO `Selector` won't accept a `FileChannel`. Non-blocking I/O is a **network** story.
:::
::::

## 5. How many connections can one server handle?

**Key idea:** the real limits are file descriptors, memory and the threading model, not the number of ports. For traditional Java, "one thread per connection" hits the ceiling first.

- **File descriptors (fds)**: every socket is an fd. The soft `ulimit -n` is often 1024 in a shell; systemd services take `LimitNOFILE`.
- **Memory**: an idle TCP connection costs a few to a few dozen KB. C10K (ten thousand connections) is an old, solved problem.
- **Threading model**: with a pool of 200 threads, request 201 queues even while the CPU sits idle.

A system that lives on long-lived connections: the WebSocket gateway holding 10 million concurrent connections in [Designing a Discord-style chat system](/en/posts/thiet-ke-he-thong-chat-discord).

::::deep[Details on fd limits, TCP buffers and ephemeral ports]
**File descriptors.** Containers inherit the runtime's settings, usually very high; system-wide there are `fs.file-max` and `fs.nr_open`. HotSpot raises the soft limit to the hard limit at startup by default (`-XX:+MaxFDLimit`), so for a JVM the number that matters is usually the hard limit.

**Memory.** Each TCP connection has kernel send/receive buffers (`tcp_rmem`/`tcp_wmem`, auto-tuned) plus application buffers.

**Threading.** "One connection, one thread" makes a thread wait on I/O, parse, and run business logic. Creating and destroying threads is expensive, so we pool them, and the pool becomes the ceiling.

:::pitfall[Ephemeral ports limit the client side, not the server]{level=senior}
A TCP connection is identified by a four-tuple (source IP, source port, destination IP, destination port), so a server listening on 8080 can accept millions of connections from different clients. The port limit only bites **outbound**: connections to the **same** destination IP:port have about 28,000 source ports (`ip_local_port_range` defaults to 32768–60999). Each actively closed connection keeps its port in TIME_WAIT for 60 seconds. The symptom is `Cannot assign requested address`; the fix is keep-alive and connection pooling. Which side holds TIME_WAIT, and the common connection errors, are in [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
:::
::::

## 6. select, poll and epoll

**Key idea:** multiplexing means one thread asks the kernel "which of these N sockets has data?". `epoll` beats `select`/`poll` because it registers once and returns only the ready fds.

- **`select`**: a bitmap of at most 1024 fds (`FD_SETSIZE`); every call copies the whole set into the kernel and scans all N fds: O(N).
- **`poll`**: drops the 1024 limit but is still O(N) per call.
- **`epoll`** separates registration from waiting:
  - `epoll_create1` creates an epoll instance (itself an fd).
  - `epoll_ctl` adds or removes a socket from the **interest set** (stored in a red-black tree), once per connection.
  - When data arrives, a kernel callback puts the socket on the **ready list**.
  - `epoll_wait` just copies the ready list out: the cost scales with the number of **ready** fds.

```mermaid
flowchart LR
    B[epoll_ctl ADD socket] --> T[Interest set - red-black tree]
    N[NIC receives a packet] -->|callback| R[Ready list]
    T -.-> R
    R -->|epoll_wait| L[Event loop handles ready fds]
```

macOS/BSD use `kqueue`, Windows uses IOCP (a completion model).

::::deep[Java's Selector on each OS, and level- vs edge-triggered]
:::til[A Java NIO `Selector` is epoll on Linux]{level=mid}
`Selector.open()` picks an implementation per OS: `EPollSelectorImpl` on Linux, `KQueueSelectorImpl` on macOS (exercise 2 prints exactly that class name), `WEPollSelectorImpl` on Windows. `register(selector, OP_READ)` maps to `epoll_ctl(ADD)` and `select()` maps to `epoll_wait`. NIO uses level-triggered mode; Netty's native `EpollEventLoopGroup` transport uses edge-triggered.
:::

:::tradeoff[Level-triggered or edge-triggered epoll]{level=senior}
- **Level-triggered (LT, the default)**: reports an fd as long as unread data remains, so a short read gets reported again next time. The cost is repeated notifications and extra system calls under load.
- **Edge-triggered (ET, `EPOLLET`)**: reports only when new data arrives, so fewer wake-ups; a good fit for carefully tuned event loops (Nginx, Netty native). You must use non-blocking sockets and read/write until `EAGAIN`, or the leftover data sits there and the connection "hangs" without a single log line.
- If you aren't writing your own event loop: use a library and let it decide.
:::
::::

## 7. From epoll to Tomcat, Netty and virtual threads

**Key idea:** all three sit on epoll and differ in which thread runs your code. Tomcat uses a worker pool, Netty runs handlers on the event loop, and virtual threads let the runtime multiplex for you.

**Tomcat's NIO connector** (Spring Boot's default):

- An **Acceptor** thread accepts connections.
- A **Poller** thread keeps a `Selector` over every open connection, including idle keep-alive ones.
- When a request arrives, the **worker pool** (`server.tomcat.threads.max`, default 200) runs the servlet in blocking style.

So Tomcat can hold 8,192 connections (`max-connections`) but only processes 200 requests **concurrently**.

**Netty** (under WebFlux and gRPC Java): a few **event loops**, each a single thread with its own Selector, serving thousands of channels. Handlers run right on the event loop, so you must never block it. This is the **Reactor pattern**: an event loop waits for fds to become ready and dispatches events to handlers. Don't confuse it with the **Actor model**, where each actor owns its state and a mailbox and communicates only by messages (Akka, Erlang). gRPC Java runs HTTP/2 on Netty; choosing REST or gRPC between services is covered in [Communication in system design: REST, gRPC, HTTP/2](/en/posts/giao-tiep-dong-bo-rest-grpc-http2).

:::pitfall[One blocking call in an event loop stalls thousands of connections]{level=senior}
Each Netty or WebFlux event loop thread serves many connections. Calling JDBC, `Thread.sleep`, Reactor's `block()` or reading a big file inside a handler blocks that thread, and **every** connection on that loop stalls with it. The symptom: p99 latency spikes while CPU stays low. Fix it by moving blocking work to `Schedulers.boundedElastic()` or using a non-blocking driver (R2DBC); BlockHound catches these calls in tests.
:::

**Virtual threads** (Java 21) keep blocking-style code. When a virtual thread reads from a socket with no data, the JDK:

1. puts the socket in non-blocking mode and registers the fd with an internal **poller** (epoll on Linux);
2. **parks** the virtual thread (sets it aside) and gives the carrier thread back to the scheduler;
3. when epoll reports the socket ready, the poller unparks it and it resumes on any carrier.

Two exceptions: file I/O has no non-blocking mode, so it occupies the carrier (the scheduler compensates with a temporary extra carrier), and on Java 21 I/O inside `synchronized` pins the carrier (fixed in Java 24, JEP 491). Pinning details are in [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread).

```properties
# Spring Boot 3.2+: run Tomcat's workers on virtual threads
spring.threads.virtual.enabled=true
```

The 200-worker ceiling disappears, but it moves to the connection pool (HikariCP defaults to 10): back-pressure (slowing intake when overloaded) in the right place, as long as acquiring a connection has a timeout. How to size the pool and set `connectionTimeout` is in [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp).

## 8. Disks: sequential, random, the page cache and fsync

**Key idea:** sequential reads are far faster than random ones, which is why write-heavy systems append. `write()` only reaches the page cache; to survive a power loss you need `fsync`.

The slides say sequential is 3–4× faster than random; in reality the gap is hundreds of times on an HDD and still tens of times for one-at-a-time reads on NVMe. That's why Kafka, PostgreSQL's WAL, InnoDB's redo log and LSM trees are all append-only (see [Why Kafka is fast](/en/posts/kafka-vi-sao-nhanh-va-ben)).

- **Reads** go through the page cache: a hit is just a memory copy.
- **Writes**: `write()` copies into the page cache, marks the pages dirty (not yet on disk) and returns. The kernel flushes after about 30 seconds (or when dirty pages exceed `vm.dirty_background_ratio`); lose power before that and data that was "successfully written" is gone.
- **`fsync`** (in Java `FileChannel.force(true)`, or open with `StandardOpenOption.DSYNC`) forces data to disk. It costs from under 1 ms (NVMe with power-loss protection) to tens of ms (HDD), so databases batch many transactions into one fsync (**group commit**).

:::tradeoff[fsync on every write or let the kernel flush]{level=senior}
- **fsync on every commit** (InnoDB `innodb_flush_log_at_trx_commit=1`): no committed transaction is lost; throughput is capped by fsync latency, relieved by group commit.
- **fsync once a second** (InnoDB `=2`, Redis `appendfsync everysec`): much faster, may lose about a second of data.
- **No fsync, rely on replication** (Kafka's default): durable because of several machines, safe only if replicas don't fail together.
:::

::::deep[IOPS for HDD, SSD and NVMe, and the fsyncgate story]
The slides also call "disks are slow" a misconception: that's only half true.

| Device | Random 4 KB reads | Sequential reads |
|---|---|---|
| 7,200 rpm HDD | ~100–200 IOPS (~0.5–1 MB/s) | ~150–250 MB/s |
| SATA SSD | ~50–100k IOPS (deep queue) | ~500 MB/s |
| NVMe SSD | hundreds of thousands of IOPS (deep queue); ~10–20k at queue depth 1 | 3–7 GB/s |

Sequential still wins on SSDs because there are fewer requests and readahead (the kernel fetches the next chunk early).

:::pitfall[Sequential is not "3–4× faster" than random]{level=mid}
On an HDD, random 4 KB reads give about 100–200 IOPS (a few hundred KB/s) while sequential reads give 150–250 MB/s: a gap of hundreds of times, because every random read waits for the head to move and the platter to spin. On NVMe the gap shrinks when many requests run in parallel, but one-at-a-time random reads are still tens of times slower than sequential. The design takeaway: write-heavy data should be appended sequentially.
:::

:::pitfall[A failed fsync can "succeed" when retried]{level=senior}
In 2018 PostgreSQL discovered ("fsyncgate") that when `fsync` fails because of a device error, Linux may mark the dirty pages clean and clear the error. A retried `fsync` then returns success although the data never reached the disk. PostgreSQL now PANICs and recovers from the WAL instead of retrying. For important data, never retry fsync and call it done.
:::
::::

## 9. File descriptors and "Too many open files"

**Key idea:** a file descriptor is the integer the kernel hands out for everything a process opens. "Too many open files" (`EMFILE`) has two very different causes: a limit too low for the real load, or an **fd leak**.

On Linux everything is a file: regular files, sockets, pipes, devices, even epoll. An fd indexes the process's fd table (0, 1, 2 are stdin, stdout, stderr). Open fds live under `/proc/<pid>/fd` or show up in `lsof -p <pid>`; inodes and links are in [part 4](/en/posts/linux-file-system-va-shell).

Look at the fd count's history: rising and falling with load means a low limit, a steady climb under constant load means a leak.

:::pitfall[Raising ulimit doesn't fix a file descriptor leak]{level=mid}
If the fd count (`ls /proc/<pid>/fd | wc -l`) keeps rising under constant load, raising the limit from 1,024 to 65,536 only postpones the outage. Find the source with `lsof -p <pid>` grouped by type and path. The usual suspects: streams outside try-with-resources, unclosed `Files.lines()`/`Files.list()` (they hold an fd until the stream is closed), and HTTP response bodies that are never closed. Track Micrometer's `process.files.open` and alert above 80% of `process.files.max`.
:::

## Exercises

Run with JDK 21 on macOS, in a scratch directory outside the repo.

### Exercise 1: Buffered vs unbuffered reads

Task: create a ~20 MB file, read it three ways (byte by byte unbuffered, byte by byte through `BufferedInputStream`, in 64 KB chunks), compare the timings and explain them.

Result: unbuffered ~7.4 seconds, `BufferedInputStream` ~100 ms, chunked ~9 ms; the gap comes from the number of system calls, not the disk.

::::deep[Exercise 1 solution: code and timings]
```java
static long unbuffered(Path file) throws IOException {
    long sum = 0;
    try (InputStream in = new FileInputStream(file.toFile())) {
        int b;
        while ((b = in.read()) != -1) sum += b;          // one system call per byte
    }
    return sum;
}

static long chunked(Path file) throws IOException {
    long sum = 0;
    byte[] chunk = new byte[64 * 1024];
    try (InputStream in = Files.newInputStream(file)) {
        for (int n; (n = in.read(chunk)) != -1; )
            for (int i = 0; i < n; i++) sum += chunk[i] & 0xff;
    }
    return sum;
}
```

The second variant is `unbuffered` wrapped in `new BufferedInputStream(..., 64 * 1024)`. `main` creates the file with `new Random(42).nextBytes(...)`, runs each variant twice and times it with `System.nanoTime()`.

Results (identical checksums): unbuffered 7,244 and 7,523 ms; `BufferedInputStream` 104 and 102 ms; chunked 9 and 8 ms. That's 20 million system calls versus ~320. `BufferedInputStream` is still slower than chunked reads because every byte is still a method call that takes an internal lock. A serious benchmark would use JMH; here the gap is large enough not to need it.
::::

### Exercise 2: A single-threaded echo server with an NIO Selector

Task: an echo server that serves many connections with **one** thread, tested with 200 concurrent clients.

::::deep[Exercise 2 solution: EchoServer and test run]
```java
public class EchoServer {
    public static void main(String[] args) throws IOException {
        try (Selector selector = Selector.open();
             ServerSocketChannel server = ServerSocketChannel.open()) {
            server.bind(new InetSocketAddress("127.0.0.1", 9090));
            server.configureBlocking(false);                 // required before register
            server.register(selector, SelectionKey.OP_ACCEPT);
            System.out.println("selector = " + selector.getClass().getSimpleName());
            while (true) {
                selector.select();                           // epoll_wait or kevent
                Iterator<SelectionKey> it = selector.selectedKeys().iterator();
                while (it.hasNext()) {
                    SelectionKey key = it.next();
                    it.remove();                             // forget this and old keys are handled again
                    if (key.isAcceptable()) {
                        SocketChannel c = server.accept();
                        c.configureBlocking(false);
                        c.register(selector, SelectionKey.OP_READ, ByteBuffer.allocate(1024));
                    } else if (key.isReadable()) {
                        echo(key);                           // full version: catch IOException, cancel key, close channel
                    }
                }
            }
        }
    }

    static void echo(SelectionKey key) throws IOException {
        SocketChannel c = (SocketChannel) key.channel();
        ByteBuffer buf = (ByteBuffer) key.attachment();
        if (c.read(buf) == -1) { key.cancel(); c.close(); return; }   // client closed
        buf.flip();
        c.write(buf);                                        // demo: assume it all fits in one write
        buf.compact();
    }
}
```

A client opened 200 sockets at once, sent `hello-i` on each and read it back: `200/200 echoed correctly by one server thread`; `printf 'ping\n' | nc -w 1 127.0.0.1 9090` printed `ping`. On macOS the program prints `KQueueSelectorImpl`; on Linux it would be `EPollSelectorImpl`.

What's simplified: `write` may not write everything when the send buffer is full (keep the remainder and register `OP_WRITE`), and heavy work must leave the selector thread. Netty does all of this for you.
::::

### Exercise 3: Create and diagnose a file descriptor leak

Task: write code that leaks fds, run it with a low limit, and diagnose it with OS tools.

::::deep[Exercise 3 solution: leaking code, lsof and the fix]
```java
static final List<Object> keepAlive = new ArrayList<>();    // simulates readers that are never closed

static String readFirstLineLeaky(Path p) throws IOException {
    BufferedReader r = Files.newBufferedReader(p);          // BUG: no try-with-resources
    keepAlive.add(r);
    return r.readLine();
}
// main: call readFirstLineLeaky in an endless loop, catch IOException, print the count, sleep 10 s
```

Run with `ulimit -n 1024` and `java -XX:-MaxFDLimit` (so the JVM doesn't raise the soft limit itself):

```text
failed after 1020 reads: java.nio.file.FileSystemException: config.txt: Too many open files
$ lsof -p <pid> | awk 'NR>1 {print $5, $NF}' | sort | uniq -c | sort -rn | head -2
1020 REG /.../config.txt
   2 REG /.../leak.log
```

The first run, without `-XX:-MaxFDLimit`, opened over 61,000 readers before failing, because the JVM had raised the soft limit to the hard limit, as section 5 says. On Linux, also use `ls -l /proc/<pid>/fd` and `cat /proc/<pid>/limits`.

The fix: `try (BufferedReader r = Files.newBufferedReader(p)) { return r.readLine(); }` plus an alert on the open-fd metric. In real life an unclosed reader usually waits for GC (the JDK closes the fd through a `Cleaner` when it's collected), so the fd count rises and falls with GC cycles; never rely on GC to close resources.
::::

## Remember

- Explain the two phases of a network read and which phase each I/O model blocks.
- Explain why `epoll` scales better than `select`/`poll`, and why regular files can't use epoll.
- Know what happens to Tomcat's request 201 and connection 9,000, and where virtual threads move that ceiling.
- Know that a successful `write()` isn't durable yet, and the three ways to trade fsync against throughput.
- Tell a low fd limit apart from an fd leak, and know what to measure.

## Interview questions

### Junior

:::interview[Is reading RAM I/O? What is DMA?]{level=junior}
**No: the CPU accesses RAM directly, while I/O is exchanging data with the outside through the kernel and drivers.**

I/O means talking to disks, the network or peripherals. DMA lets a device copy data into RAM without the CPU, then signal completion with an interrupt.
:::

:::interview[What is a file descriptor? What does "Too many open files" mean?]{level=junior}
**An fd is an integer the kernel returns when a process opens a file, socket, pipe or device; the error means the process hit its fd limit.**

The limit is set by `ulimit -n` or `LimitNOFILE`. You hit it because the limit is low or because fds are leaking. An fd count that only ever grows is a leak.
:::

:::interview[Why wrap a `FileInputStream` in a `BufferedInputStream`?]{level=junior}
**Because `FileInputStream.read()` is unbuffered, so every call is a system call.**

Reading 20 MB byte by byte takes seconds, with a 64 KB buffer about 100 ms. Add try-with-resources so the stream is always closed.
:::

### Mid

:::interview[Explain blocking, non-blocking, multiplexed and asynchronous I/O.]{level=mid}
**They differ in which phase blocks the thread: waiting for data, or copying it from kernel to user space.**

Blocking blocks in both. Non-blocking returns `EAGAIN` if there's no data yet. Multiplexing lets one thread wait on many fds. Asynchronous (io_uring, IOCP) blocks in neither. The first three are still synchronous because the thread waits during the copy.
:::

:::interview[Why does epoll scale better than select and poll?]{level=mid}
**Because epoll registers each fd once and `epoll_wait` costs only as much as the ready fds, while select/poll scan all N fds on every call.**

`select`/`poll` take the whole fd set on every call and both the kernel and the application scan all N fds: O(N), and `select` is capped at 1,024. `epoll` registers with `epoll_ctl` (a red-black tree), and the kernel moves fds onto a ready list via callbacks when data arrives.
:::

:::interview[Is a server listening on port 8080 limited to 65,535 connections?]{level=mid}
**No. A connection is identified by the source and destination IP/port four-tuple, so the real limits are fds, memory and the threading model.**

The port limit only affects outbound connections to the same destination (~28,000 source ports, 60-second TIME_WAIT), which is why you need connection pooling and keep-alive.
:::

### Senior

:::interview[Tomcat has 200 threads by default. What happens to request 201 and connection 9,000?]{level=senior}
**Request 201 is accepted but waits for a free worker; connection 9,000 exceeds `max-connections` (8,192), so it waits in the backlog and is refused once that fills.**

The NIO connector separates holding connections from processing them: the Poller holds up to 8,192 connections, the worker pool (200) runs servlets. Beyond 8,192 connections, new ones wait in the `accept-count` backlog (100); once that fills, clients time out or are refused. Virtual threads remove the 200 ceiling, but it moves to the connection pool, which needs a timeout.
:::

:::interview[How do virtual threads run blocking code on top of epoll?]{level=senior}
**The JDK turns a blocking read into: register the fd with epoll, park the virtual thread, unpark it when the socket is ready.**

When a virtual thread reads a socket with no data, the JDK switches the socket to non-blocking, registers the fd with an internal poller (epoll on Linux), parks the virtual thread and unmounts it from its carrier. When epoll reports readiness, the poller unparks it and it resumes on any carrier, with its stack kept on the heap. Exceptions: file I/O occupies the carrier (the scheduler compensates with a temporary carrier), and on Java 21 I/O inside `synchronized` pins (fixed in Java 24).
:::

:::interview[`write()` returned successfully, then the machine lost power. Is the data there?]{level=senior}
**Maybe not: `write()` only copies into the page cache and the kernel flushes later.**

Durability needs `fsync` (`FileChannel.force(true)`). Databases fsync every commit with group commit, or relax to once a second and accept losing up to a second; Kafka relies on replication.
:::

:::interview[A service throws "Too many open files" at 3 a.m. How do you investigate?]{level=senior}
**Check the limit and the current fd count, use the metric's history to tell a low limit from a leak, then find the source with `lsof`.**

- Check the limit (`cat /proc/<pid>/limits`) and the open fd count (`ls /proc/<pid>/fd | wc -l`).
- The fd metric's history: rising with load and falling back means the limit is too low, a steady climb means a leak.
- Group fds with `lsof -p <pid>` and `ss -tanp`: many handles to the same path mean unclosed streams; many CLOSE_WAIT sockets to one host mean unclosed response bodies.
- Fix the root cause in code and alert when fds exceed 80% of the limit.
:::

## Useful phrases for interviews

- "The thread isn't burning CPU, it's parked waiting on I/O, so adding cores won't help."
- "An unbuffered read is one system call per byte, which is why buffering gives a hundredfold speed-up."
- "epoll's cost scales with the number of ready sockets, not the number of open ones."
- "Tomcat holds thousands of connections with one poller, but only processes as many requests as it has worker threads."
- "Never block the event loop; push blocking work onto a separate scheduler."
- "With virtual threads the ceiling moves from the thread pool to the database connection pool."
- "A successful `write()` only means the data reached the page cache; durability needs an fsync or replication."
- "If the fd count keeps climbing under steady load, it's a leak, and raising the ulimit just buys time."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
