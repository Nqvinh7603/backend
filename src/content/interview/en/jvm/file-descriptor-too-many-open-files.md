---
title: "What is a file descriptor? How do you investigate \"Too many open files\" at 3 a.m.?"
level: mid
access: pro
order: 220
subtopic: os-under-jvm
tags: [file-descriptor, linux, troubleshooting]
posts: [io-model-epoll-va-file-descriptor]
related: [tomcat-threads-connections-limits, io-models-blocking-epoll-virtual-threads]
quiz:
  question: "A service reports \"Too many open files\" and `ss` shows thousands of sockets in `CLOSE_WAIT`. Which conclusion is right?"
  options:
    - "The remote side forgot to close; raising `ulimit -n` fixes it"
    - "We got the FIN but never `close()` the socket: a leak in our code"
    - "The kernel ran out of ephemeral ports; widening the range is enough"
    - "GC is slow; a bigger heap lets sockets be reclaimed faster"
  answer: 1
  why: "`CLOSE_WAIT` means the peer closed but our application never called `close()`, so the fd stays held. Raising `ulimit` only hides the symptom; the fix is try-with-resources and closing responses."
  wrong:
    - "`CLOSE_WAIT` means the remote side has already closed and ours has not. Raising `ulimit -n` only delays the error."
    - "Running out of ephemeral ports gives a different error on outgoing connects and leaves no `CLOSE_WAIT` sockets."
    - "Sockets must be closed with `close()` in code, not left to GC; a bigger heap even makes GC run less often."
---

## Short answer

A **file descriptor** (fd) is a number the kernel gives a process to hold a **file or socket**. "Too many open files" means hitting **`ulimit -n`**, usually from **opening without closing**.

```mermaid
flowchart TD
  A["Too many open files"] --> L["Compare fd count to limit<br/>/proc/pid/limits"]
  L --> T["lsof by type<br/>file, socket, pipe"]
  T -->|"socket"| S["ss: many CLOSE_WAIT<br/>means not closed"]
  T -->|"file"| F["Find missing<br/>try-with-resources"]
  L --> M["Metric over time<br/>steady climb is a leak"]
```



**3 points to say:**

1. An fd is a handle to a file or socket.
2. Many `CLOSE_WAIT`: we forgot to close.
3. Raising `ulimit` only hides it.

## 1. What uses fds?

Like parking tickets: every opened file or connection takes a ticket, and if nobody returns them, the lot runs out.

- Every TCP connection, incoming and outgoing.
- Every open file: logs, uploads, `Files.lines`.
- Every JAR on the classpath.

## 2. In what order do you investigate?

1. **Limit and usage**: `ls /proc/<pid>/fd | wc -l`, compared with `/proc/<pid>/limits`.
2. **Kind of fd**: `lsof -p <pid>` shows files or sockets.
3. **Sockets**: `ss -tanp`; many `CLOSE_WAIT` means the other side closed but our app never called `close()`.
4. **Files**: find places that open without try-with-resources.

```java
try (Stream<String> lines = Files.lines(path)) {  // holds an fd until closed
  return lines.filter(l -> l.startsWith("ERR")).count();
}
```

## 3. Is a server on port 8080 limited to 65,535 connections?

No. A connection is identified by 4 things (IP and port on both ends), so one server port accepts many clients. The 65,535-port limit applies to the **client side** when opening many connections to the same destination.

## Follow-up questions

- **Why does it blow up at 3 a.m.?** A batch job opens many files at once, or a slow downstream makes connections pile up.
- **Can you rely on the GC to close files?** No; close them in try-with-resources.
- **Trap:** "fds are only for files." Sockets are fds too, so servers with many connections are the main victims.
