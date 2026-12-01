---
title: "Blocking, non-blocking, multiplexed and async I/O: what's the difference? Why does epoll scale better than select?"
level: mid
access: pro
order: 230
subtopic: os-under-jvm
tags: [io, epoll, nio, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [file-descriptor-too-many-open-files, tomcat-threads-connections-limits, java-virtual-threads]
quiz:
  question: "A server holds 10,000 connections and only a few have data at any moment. Why does `epoll` scale better than `select`?"
  options:
    - "`epoll` creates one thread per connection, so it is more parallel"
    - "`epoll` copies data out of the kernel faster for each connection"
    - "It registers fds once and returns only ready ones, no full scan"
    - "`select` only works for files, not for sockets"
  answer: 2
  why: "`select` costs O(n) in the number of fds on every call (and caps at 1024); `epoll_ctl` registers once and `epoll_wait` returns only ready fds. It does not make a single request faster."
---

## Short answer

**Blocking** sleeps inside `read`; **non-blocking** returns at once (`EAGAIN`) so you ask again; **multiplexing** lets one thread wait on many fds; **async** lets the kernel finish copying and then notify. **epoll scales** because fds are registered once and it **returns only ready fds**.

```mermaid
sequenceDiagram
  participant V as Virtual thread
  participant J as JDK poller
  participant K as Kernel epoll
  V->>J: read socket, no data yet
  J->>K: register fd once
  Note over V: unmount, free the carrier thread
  K-->>J: return only ready fds
  J-->>V: mount again, keep reading
```

**3 points to say:**

1. Four models: **blocking** sleeps, **non-blocking** polls again, **multiplexing** (`select`/`poll`/`epoll`, the base of NIO, Netty) waits on many fds, **async** (`io_uring`, IOCP) is notified when done.
2. **epoll**: `epoll_ctl` **registers once**, **returns only ready fds**; `select` scans every fd, O(n), max 1024.
3. **Virtual threads** = blocking code running on epoll; non-blocking doesn't make one request faster, it lets **few threads serve many connections**.

## 1. What is I/O?

Data exchange between CPU/RAM and **external devices** (disks, network cards). Reading RAM is not I/O. Devices use **DMA** (direct memory access) to copy data into RAM without occupying the CPU.

## 2. How do the four models differ?

| Model | What the thread does while data isn't ready | Example |
|---|---|---|
| Blocking | sleeps inside `read` | classic `InputStream` |
| Non-blocking | gets `EAGAIN`, asks again itself | a socket in non-blocking mode |
| Multiplexing | one thread waits on many fds at once | `select`/`poll`/`epoll`, NIO `Selector`, Netty |
| Async | doesn't wait; the kernel reports when the copy is done | `io_uring`, Windows IOCP |

## 3. Why does epoll scale better than select?

| Criterion | select/poll | epoll |
|---|---|---|
| Registration | pass the whole fd list on every call | `epoll_ctl` once, the kernel keeps it |
| Kernel check | scans every fd, O(n) | a callback puts fds on a ready list |
| Returns | the caller must scan everything | only ready fds |
| Limit | `select` max 1024 fds | per `ulimit -n` |

10,000 connections with only 50 carrying data: `select` scans 10,000 fds every round, `epoll_wait` returns just 50. The cost is **O(events)** instead of O(total fds).

## 4. Virtual threads write blocking code yet run on epoll?

Java 21: when a virtual thread reads a socket with no data, the JDK registers the fd with a poller (epoll on Linux) and **unmounts** the virtual thread from its carrier; when epoll reports readiness, it runs again. The code stays blocking, but you only need as many carrier threads as cores. Details are in [What virtual threads help with and what they don't](/en/interview/concurrency/java-virtual-threads/).

## Follow-up questions

- **Why wrap `FileInputStream` in `BufferedInputStream`?** Each one-byte `read()` is a system call (a user/kernel switch, hundreds of ns); the buffer reads 8 KB blocks, cutting syscalls by thousands of times.
- **Do you still need WebFlux with virtual threads?** Rarely for scaling I/O; reactive still helps with backpressure and streaming.
- **What I/O limits do virtual threads have?** File I/O on Linux has no real epoll, so the JDK temporarily adds carriers; `synchronized` around I/O causes pinning in Java 21 (fixed in Java 24).
- **Trap:** "Java NIO is async I/O." The NIO selector is multiplexing over non-blocking I/O; `AsynchronousFileChannel` on Linux actually uses a thread pool.

::::deep[epoll edge-triggered vs level-triggered]
- **Level-triggered** (the default): epoll keeps reporting while the fd has unread data.
- **Edge-triggered**: only reports on state changes; you must read until `EAGAIN` each time or you'll miss data.
- Netty has an epoll native transport that uses epoll directly instead of going through the NIO `Selector`.
::::
