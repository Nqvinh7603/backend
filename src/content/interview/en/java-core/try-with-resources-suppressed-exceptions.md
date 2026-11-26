---
title: "What problem does try-with-resources solve? What is a suppressed exception?"
level: mid
access: free
order: 260
tags: [exceptions, resources]
posts: [exception-trong-java]
related: [java-final-finally-finalize, java-checked-vs-unchecked-exceptions]
---

## Short answer

try-with-resources automatically calls `close()` on every `AutoCloseable` resource (connection, stream, file) when the block ends, on success or exception, in reverse order of opening. It replaces long, error-prone manual `finally` blocks. If both the `try` body and `close()` throw, the body's exception stays primary and the one from `close()` is attached to it as suppressed, available via `getSuppressed()`, so the original error is never lost.

## Deep dive

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    try (ResultSet rs = ps.executeQuery()) { ... }
} // closes ps, then c, even if executeQuery throws
```

The old way with `finally`:

```java
InputStream in = null;
try { in = open(); read(in); }
finally { if (in != null) in.close(); }  // if close() throws, the exception from read() is lost
```

In the old style, an exception in `finally` replaces the original one, so logs show only "close failed" instead of the real cause. try-with-resources fixes exactly that via `Throwable.addSuppressed`.

Details worth remembering:
- Resource variables are implicitly `final`; since Java 9 you can use a previously declared effectively final variable: `try (conn) { ... }`.
- Attached `catch` and `finally` blocks run after resources are closed.
- A `null` resource is skipped; `close()` is not called.
- When writing your own resource class, implement `AutoCloseable` and make `close()` idempotent.

## Tips & follow-ups

- Senior angle: connection pool leaks (HikariCP's "Connection is not available, request timed out") usually come from unclosed connections in manual JDBC code; enable `leakDetectionThreshold` to find them.
- In Spring you rarely open connections yourself (`JdbcTemplate`/JPA manage them), but streams from `Files.lines` or `repository.streamAll()` must still be closed.
- Follow-up: "`Closeable` vs `AutoCloseable`?" → `Closeable` is the I/O subtype; its `close()` throws `IOException` and must be idempotent.
- **Common misconception:** "The GC will close files/connections." GC timing is not guaranteed; OS resources run out long before it runs.
