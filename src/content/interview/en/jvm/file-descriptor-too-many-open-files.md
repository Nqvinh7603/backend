---
title: "What is a file descriptor? How do you investigate \"Too many open files\" at 3 a.m.?"
level: junior
access: pro
order: 20
tags: [file-descriptor, linux, troubleshooting]
posts: [io-model-epoll-va-file-descriptor]
related: [tomcat-threads-connections-limits, io-models-blocking-epoll-virtual-threads]
---

## Short answer

A file descriptor (fd) is an integer the kernel hands a process to refer to an open resource: a file, socket, pipe or epoll instance. Every TCP connection, every file being read, every JAR on the classpath costs one fd. "Too many open files" (`EMFILE`) means the process hit its `ulimit -n` limit (often 1024 by default, frequently 1,048,576 in containers), either because of genuinely high load or, more often, a leak: things opened and never closed.

## Deep dive

### Investigate in order
1. Check limit and usage: `cat /proc/<pid>/limits | grep "open files"`, `ls /proc/<pid>/fd | wc -l`.
2. Classify fds: `lsof -p <pid> | awk '{print $5}' | sort | uniq -c` to see files vs `IPv4` sockets vs pipes.
3. If sockets: `ss -tanp | grep <pid>`; lots of `CLOSE_WAIT` means our side isn't closing (an HTTP client response never closed, a misconfigured pool). Lots of `ESTABLISHED` to one host means an unbounded pool or a new client per request.
4. If files: find code that opens without `try-with-resources` (`Files.lines`, `Files.list`, `FileInputStream`).
5. Compare with metrics over time (Micrometer's `process_files_open_files`): steady growth is a leak, spikes with traffic mean missing limits.

```java
try (Stream<String> lines = Files.lines(path)) {     // Files.lines holds an fd until closed
    return lines.filter(l -> l.startsWith("ERR")).count();
}
```

A 3 a.m. failure is often a batch job or cron opening many files, or a slow downstream causing connections to pile up.

### Is a server on port 8080 limited to 65,535 connections?
No. A TCP connection is identified by the 4-tuple (src IP, src port, dst IP, dst port); the server uses one port, and different clients make different connections. The real limits are fds, RAM for socket buffers and `somaxconn`. The 65,535 source-port limit applies on the **client** side when opening many connections to the same destination (e.g. a service calling the same DB or proxy).

## Tips & follow-ups

- Raising `ulimit` (`LimitNOFILE` in systemd) only treats the symptom; find the leak.
- Bonus points: watch `TIME_WAIT` on the client side and use connection pooling/keep-alive to avoid exhausting source ports.
- Close resources in `finally`/try-with-resources; never rely on the GC or finalizers.
- **Common misconception:** "fds are only for files". Sockets and epoll are fds too, so connection-heavy servers are the main victims.
