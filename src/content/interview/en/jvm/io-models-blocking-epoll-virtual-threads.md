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

The four models differ in what the thread does while there is no data yet. epoll scales well because it returns only the connections that have data.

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

## 1. How the four I/O models behave with no data yet

A thread reads a socket and no byte has arrived. The four models handle this moment differently:

| Model | When no data yet | Example |
|---|---|---|
| Blocking | thread sleeps in `read` | classic `InputStream` |
| Non-blocking | gets `EAGAIN`, asks again | non-blocking socket |
| Multiplexing | one thread waits on many fds | `epoll`, NIO, Netty |
| Async | the kernel notifies when done | `io_uring` |

Blocking is the easiest to write, but every connection occupies a thread. Servers that hold many connections use multiplexing.

## 2. Comparing `select`, `poll` and `epoll`

Say a server holds 10,000 connections and 50 of them have data. `select` takes at most 1,024 fds per call, so 10,000 connections don't fit. `poll` drops that limit, but every call still hands the whole list to the kernel and scans all 10,000 entries to find the 50.

With `epoll` each fd is registered once through `epoll_ctl`, and `epoll_wait` then returns just the 50 that are ready. A single request gets no faster, but one thread can watch all 10,000 connections.

## 3. How virtual threads use epoll to wait for I/O

Since Java 21, when a virtual thread reads a socket with no data yet, the JDK registers the fd with epoll, sets the virtual thread aside and frees the real thread for other work. When data arrives, it continues from the line where it stopped. You write plain sequential code and still hold as many connections as Netty would.

## Follow-up questions

- **Still need WebFlux with virtual threads?** Rarely for I/O scaling; reactive is still useful for streaming with flow control.
- **Does epoll have the 1,024-fd limit?** No, the number of fds follows the process's `ulimit -n`.
- **Trap:** Calling Java NIO async I/O names the wrong model. A selector only tells you which sockets are readable and your thread still does the reading, so it is multiplexing.
