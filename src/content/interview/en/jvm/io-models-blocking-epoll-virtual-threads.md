---
title: "Blocking, non-blocking, multiplexed and async I/O: what's the difference? Why does epoll scale better than select?"
level: mid
access: pro
order: 230
subtopic: os-under-jvm
tags: [io, epoll, nio, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [file-descriptor-too-many-open-files, tomcat-threads-connections-limits, java-virtual-threads]
---

## Short answer

**Blocking**: the thread calls `read` and sleeps until data arrives. **Non-blocking**: `read` returns immediately (`EAGAIN`) and you ask again. **Multiplexing**: one thread asks the kernel "of these thousands of fds, which are ready?" (`select`/`poll`/`epoll`), the basis of Java NIO, Netty, Tomcat NIO. **Async**: the kernel finishes copying the data and then notifies you (`io_uring`, IOCP). **epoll scales well** because fds are registered once and **only ready fds are returned**.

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

## Summary

- Blocking sleeps; non-blocking polls; multiplexing waits on many fds; async is notified when done.
- epoll: register once, return only ready fds.
- Virtual threads = blocking code on top of epoll.
- Non-blocking doesn't make one request faster; it lets few threads serve many connections.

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
