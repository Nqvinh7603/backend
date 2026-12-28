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

A file descriptor (fd) is the number the kernel gives each file or socket a process has open. "Too many open files" means the process hit `ulimit -n`, usually because something opens and never closes.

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

## 1. What uses file descriptors in a Java process

`java.io.IOException: Too many open files` shows up in the log, and from that minute the service can't accept another connection. The process has used up its fds. They go to:

- Every TCP connection, incoming and outgoing.
- Every open file: logs, uploads, `Files.lines`.
- Every JAR file the JVM has opened.

## 2. Steps to find a file descriptor leak

1. Count with `ls /proc/<pid>/fd | wc -l` and compare with the limit in `/proc/<pid>/limits`.
2. Run `lsof -p <pid>` to see whether most are files or sockets.
3. For sockets, run `ss -tanp`. Many `CLOSE_WAIT` means the other side closed but our app never called `close()`.
4. For files, look for places that open without try-with-resources. `Files.lines` is easy to forget:

```java
try (Stream<String> lines = Files.lines(path)) {  // holds an fd until closed
  return lines.filter(l -> l.startsWith("ERR")).count();
}
```

Look at the fd count over time as well. A steady climb all day is a leak. If it only jumps at peak traffic and comes back down, the limit really is too low, and raising `ulimit` is the right fix.

## 3. The 65,535 port limit doesn't cover incoming connections

The kernel tells connections apart by the IP and port on both ends, so one port 8080 can hold a great many clients. The 65,535 figure only stops you on outgoing calls: one IP opening too many connections to the same destination runs out of source ports.

## Follow-up questions

- **Why does the error often appear at 3 a.m.?** A batch job opens many files at once, or a slow downstream makes connections pile up.
- **Can you rely on the GC to close files?** No, you never know when it will run. Close them in try-with-resources.
- **Trap:** Reading "files" in the message and hunting only for files sends you the wrong way. Sockets use fds too, and on a busy server they are usually most of them.
