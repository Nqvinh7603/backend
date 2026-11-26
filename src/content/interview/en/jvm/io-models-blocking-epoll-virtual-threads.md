---
title: "Blocking, non-blocking, multiplexed and async I/O: what's the difference? Why does epoll scale better than select?"
level: mid
access: pro
order: 60
tags: [io, epoll, nio, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [file-descriptor-too-many-open-files, tomcat-threads-connections-limits]
---

## Short answer

I/O is data exchange between CPU/RAM and external devices (disks, NICs); reading RAM is not I/O, and devices use DMA to copy data into RAM without occupying the CPU. Blocking: the thread calls `read` and sleeps until data arrives. Non-blocking: `read` returns immediately (`EAGAIN`) and you ask again. Multiplexing: one thread asks the kernel "which of these thousands of fds are ready?" (`select`/`poll`/`epoll`); that's the basis of Java NIO, Netty and Tomcat's NIO connector. Async: the kernel completes the whole copy and then notifies you (`io_uring`, Windows IOCP). epoll scales because fds are registered once and only ready fds are returned, costing O(events) instead of O(total fds).

## Deep dive

| | select/poll | epoll |
|---|---|---|
| Registration | pass the full fd list on every call | `epoll_ctl` once, kernel keeps it |
| Kernel check | scans every fd, O(n) | callbacks push fds onto a ready list |
| Returns | caller must scan everything again | only ready fds |
| Limit | `select` max 1024 fds | bounded by `ulimit -n` |

With 10,000 connections of which 50 have data, `select` scans 10,000 fds per loop; `epoll_wait` returns just the 50.

### Why wrap a FileInputStream in a BufferedInputStream
Each single-byte `read()` on a `FileInputStream` is a system call (user/kernel mode switch, hundreds of ns). `BufferedInputStream` reads an 8 KB block and serves from memory, cutting syscalls by thousands of times.

### How virtual threads run blocking code on epoll
In Java 21, when a virtual thread calls socket `read` and no data is available, the JDK puts the socket in non-blocking mode, registers the fd with a poller (epoll on Linux), and **unmounts** the virtual thread from its carrier thread (its stack is saved on the heap). When epoll signals readiness, the virtual thread is rescheduled on a carrier in a `ForkJoinPool`. Developers write familiar blocking code, while carrier threads number only as many as cores.

Caveats: file I/O on Linux has no real epoll, so the JDK temporarily adds carriers; `synchronized` around I/O causes pinning in Java 21 (fixed in Java 24).

## Tips & follow-ups

- Bonus points: epoll edge-triggered vs level-triggered; Netty's native epoll transport.
- Follow-up: "Do we still need reactive (WebFlux) with virtual threads?" → much less for I/O scalability; reactive still helps with backpressure and streaming.
- Non-blocking doesn't make a single request faster; the win is fewer threads for many connections.
- **Common misconception:** "Java NIO is async I/O". The NIO selector is multiplexing over non-blocking I/O; `AsynchronousFileChannel` on Linux actually uses a thread pool.
