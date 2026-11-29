---
title: "What problem does try-with-resources solve? What is a suppressed exception?"
level: mid
access: free
order: 520
subtopic: exceptions
tags: [exceptions, resources]
posts: [exception-trong-java]
related: [java-final-finally-finalize, java-checked-vs-unchecked-exceptions]
---

## Short answer

try-with-resources **calls `close()` automatically** on every `AutoCloseable` resource (connection, stream, file) when the block ends, **whether it succeeds or throws**, in **reverse order** of opening. If both the `try` body and `close()` throw, **the body's exception is the primary one**, and the `close()` exception is attached as **suppressed** (`getSuppressed()`), so **the original error is never lost**.

## 1. How do you write it?

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    try (ResultSet rs = ps.executeQuery()) { ... }
}   // closes ps, then c, even if executeQuery throws
```

## 2. What was wrong with the old `finally` way?

```java
InputStream in = null;
try { in = open(); read(in); }
finally { if (in != null) in.close(); }   // if close() throws, the read() exception is lost
```

An exception in `finally` **replaces** the original: the log only says "close failed" and the real cause is gone. try-with-resources fixes exactly this with `Throwable.addSuppressed`.

## 3. Which details are worth remembering?

- **Resource variables are implicitly `final`**; since Java 9 you can use an effectively final variable declared earlier: `try (conn) { ... }`.
- **Attached `catch` and `finally`** run **after** the resources are closed.
- **`null` resources** are skipped; `close()` isn't called.
- **Your own resource class**: implement `AutoCloseable` and make `close()` idempotent (safe to call more than once).

## 4. `Closeable` vs `AutoCloseable`?

| Criterion | `AutoCloseable` | `Closeable` |
|---|---|---|
| Relationship | the base interface | a sub-interface for I/O |
| `close()` throws | `Exception` | `IOException` |
| Idempotent | encouraged | required |

## Summary

- Resources close automatically, in reverse order of opening.
- The body's exception is primary; the `close()` failure becomes suppressed.
- Replaces manual `finally`, which loses the original error.
- `catch`/`finally` run after closing.

## Follow-up questions

- **HikariCP reports "Connection is not available, request timed out"?** Usually a connection left open in manual JDBC code; enable `leakDetectionThreshold` to find it.
- **Is it still needed with Spring?** `JdbcTemplate`/JPA manage connections, but streams from `Files.lines` or `repository.streamAll()` must still be closed.
- **Trap:** "The GC will close files/connections." The GC guarantees no timing; OS resources run out before it runs.
