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
  wrong:
    - "`epoll` does the opposite: one thread watches thousands of connections, with no thread per connection."
    - "`epoll` only reports which fds are ready; the data is still read with `read()` at the same speed."
    - "`select` has always worked with sockets; its weakness is scanning every fd per call and the 1024-fd limit."
---

## Short answer

**Blocking** sleeps for data, **non-blocking** asks again, **multiplexing** lets one thread wait on many connections, **async** gets notified when done. **epoll** returns **only connections with data**.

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

1. Four ways to wait for data.
2. epoll registers once, returns ready fds.
3. Virtual threads run on top of epoll.

## 1. How do the four models differ?

Like waiting for food: stand at the counter (blocking), check back now and then (non-blocking), one person watches many counters (multiplexing), leave your number and get a call (async).

| Model | When no data yet | Example |
|---|---|---|
| Blocking | thread sleeps in `read` | classic `InputStream` |
| Non-blocking | gets `EAGAIN`, asks again | non-blocking socket |
| Multiplexing | one thread waits on many fds | `epoll`, NIO, Netty |
| Async | the kernel notifies when done | `io_uring` |

## 2. Why does epoll scale better than select?

10,000 connections, only 50 with data:

- `select` **scans all 10,000** every call, and caps at 1,024 fds.
- `epoll` **registers once**, and `epoll_wait` **returns just the 50** that are ready.

epoll doesn't make one request faster; it lets **few threads serve many connections**.

## 3. Where do virtual threads fit?

When a virtual thread (Java 21) reads a socket with no data yet, the JDK registers it with epoll and **parks the virtual thread**, freeing the real thread for other work. The code stays readable blocking code but scales like Netty.

## Follow-up questions

- **Still need WebFlux with virtual threads?** Rarely for I/O scaling; reactive is still useful for streaming with flow control.
- **How many fds can `select` watch?** 1,024; epoll follows `ulimit -n`.
- **Trap:** "Java NIO is async I/O." The NIO selector is multiplexing on non-blocking I/O, not async.
