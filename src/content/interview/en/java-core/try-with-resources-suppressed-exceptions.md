---
title: "What problem does try-with-resources solve? What is a suppressed exception?"
level: mid
access: pro
order: 520
subtopic: exceptions
tier: extended
tags: [exceptions, resources]
posts: [exception-trong-java]
related: [java-final-finally-finalize, java-checked-vs-unchecked-exceptions]
quiz:
  question: "In try-with-resources, the body throws `A` and then `close()` throws `B`. What does the caller get?"
  options:
    - "`B`, because `close()` runs last"
    - "`B`, with `A` as suppressed"
    - "Nothing; both are swallowed"
    - "`A`, with `B` attached to it as suppressed"
  answer: 3
  why: "The body's exception is primary and the `close()` failure sits in `getSuppressed()`. It is the manual `finally` pattern that lets `B` hide the original `A`."
  wrong:
    - "That is what a hand-written `finally` does. try-with-resources keeps the body's exception as the primary one."
    - "It is the reverse: the body's exception is primary, and the one from `close()` is attached as suppressed."
    - "Nothing is swallowed: the caller still gets `A` and can read `B` through `getSuppressed()`."
---

## Short answer

try-with-resources calls `close()` for you when the block ends, whether it failed or not. If `close()` fails as well, the original error is kept.

```mermaid
flowchart TD
  O["Open c, then ps"] --> B["try body runs"]
  B -->|"finishes or throws"| C["close ps, then c<br/>reverse order"]
  C -->|"close also throws"| S["addSuppressed onto<br/>body's exception"]
  C --> F["catch, finally run after"]
```

**3 points to say:**

1. Resources close in reverse order of opening.
2. The `close()` error goes into `getSuppressed()`.
3. `catch` and `finally` run after closing.

## 1. A missed `close()` on a failed query drains the connection pool

HikariCP has 10 connections by default. If a query throws before the `close()` line, that connection never returns to the pool. After ten of those, the next caller waits 30 seconds and gets `Connection is not available, request timed out`.

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    ps.executeQuery();
}   // closes ps, then c, even if executeQuery fails
```

Written this way, the connection always goes back. `ps` was opened last and closes first, because it still needs `c`.

## 2. `close()` in `finally` loses the error from `read()`

```java
try { read(in); }
finally { in.close(); }  // if close() fails, the read() error is lost
```

An exception thrown from `finally` replaces the one thrown in `try`. The log shows only the failed close, while the cause was in `read()`.

With try-with-resources the caller gets the `read()` error. The `close()` error is attached to it through `addSuppressed`, and the stack trace prints it on a `Suppressed:` line.

## 3. Your own class needs `AutoCloseable`

Implement `close()` and the class works in `try (...)`. Write it so that a second `close()` call does no harm. If the resource is `null`, Java skips it and never calls `close()`.

## Follow-up questions

- **How do you find the code that leaks connections?** Turn on HikariCP's `leakDetectionThreshold`; it logs the stack trace of whoever has held one too long.
- **Still needed with Spring?** `JdbcTemplate` returns connections itself, but you must still close a stream from `Files.lines`.
- **Trap:** Counting on the GC to close files and connections. The GC reacts to memory, so with a roomy heap the pool runs dry first.
