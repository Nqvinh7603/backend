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
---

## Short answer

A **file descriptor** (fd) is an integer the kernel gives a process to refer to an open **file, socket, pipe, or epoll instance**. "Too many open files" (`EMFILE`) means the process **hit `ulimit -n`**; real high load happens, but more often it's a **leak: opened and never closed**.

```mermaid
flowchart TD
  A["Too many open files"] --> L["Compare fd count to limit<br/>/proc/pid/limits"]
  L --> T["lsof by type<br/>file, socket, pipe"]
  T -->|"socket"| S["ss: many CLOSE_WAIT<br/>means not closed"]
  T -->|"file"| F["Find missing<br/>try-with-resources"]
  L --> M["Metric over time<br/>steady climb is a leak"]
```

**3 points to say:**

1. **fd** = a handle to a file, socket, pipe, epoll; `EMFILE` = hitting **`ulimit -n`** (often 1024 by default, containers often 1,048,576).
2. **`lsof`** classifies fds, **`ss`** shows socket states; lots of **`CLOSE_WAIT`** means our side forgot to close.
3. **Raising `ulimit`** only hides the symptom; fix the root by **closing resources** (try-with-resources) and limiting connections.

## 1. What uses fds?

- **Every TCP connection**: incoming and outgoing.
- **Every open file**: logs, uploads, `Files.lines`.
- **Every JAR on the classpath**.
- **Pipes, epoll instances**.

## 2. In what order do you investigate?

1. **Limit and usage**: `cat /proc/<pid>/limits | grep "open files"`, `ls /proc/<pid>/fd | wc -l`.
2. **Classify fds**: `lsof -p <pid> | awk '{print $5}' | sort | uniq -c` to see files, `IPv4` sockets or pipes.
3. **If sockets**: `ss -tanp | grep <pid>`.
   - Many `CLOSE_WAIT`: our side isn't closing connections (an HTTP client response never closed, a misconfigured pool).
   - Many `ESTABLISHED` to one host: an unbounded pool, or a new client per request.
4. **If files**: find opens without try-with-resources (`Files.lines`, `Files.list`, `FileInputStream`).
5. **Compare with metrics over time** (Micrometer's `process_files_open_files`): a steady climb is a leak, jumps with traffic mean missing limits.

```java
try (Stream<String> lines = Files.lines(path)) {   // Files.lines holds an fd until closed
    return lines.filter(l -> l.startsWith("ERR")).count();
}
```

## 3. Why does it often blow up at 3 a.m.?

- **Batch jobs or crons** opening many files at once.
- **A slow downstream** piling up connections that don't return to the pool in time.

## 4. Is a server on port 8080 limited to 65,535 connections?

No. A TCP connection is identified by **a 4-tuple** (src IP, src port, dst IP, dst port); the server uses one port, and each distinct client is a distinct connection. The real limits are fds, RAM for socket buffers, and `somaxconn`.

The 65,535 source-port limit applies **on the client side**, when opening many connections to **the same destination** (a service calling the same DB/proxy).

## Follow-up questions

- **Is raising `ulimit` (`LimitNOFILE` in systemd) enough?** No, it only hides the symptom; find the leak.
- **What if the client side runs out of source ports?** Watch `TIME_WAIT`, use connection pools and keep-alive.
- **Can you rely on the GC to close things?** No; close in try-with-resources/`finally`, never rely on the GC or finalizers.
- **Trap:** "fds are only for files." Sockets and epoll are fds too, so busy servers are the main victims.
