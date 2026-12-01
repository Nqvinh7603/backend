---
title: "What problem does try-with-resources solve? What is a suppressed exception?"
level: mid
access: free
order: 520
subtopic: exceptions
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
---

## Short answer

try-with-resources **calls `close()` automatically** on every `AutoCloseable` resource when the block ends, **whether it succeeded or threw**, in **reverse order** of opening. If both the body and `close()` throw, the `close()` error becomes **suppressed**, so **the original error isn't lost**.

```mermaid
flowchart TD
  O["Open c, then ps"] --> B["try body runs"]
  B -->|"finishes or throws"| C["close ps, then c<br/>reverse order"]
  C -->|"close also throws"| S["addSuppressed onto<br/>body's exception"]
  C --> F["catch, finally run after"]
```

**3 points to say:**

1. It calls **`close()`** on every `AutoCloseable` **whether the body succeeds or throws**, in **reverse order** of opening.
2. If body and `close()` both throw: **the body's exception wins**, the `close()` error becomes **suppressed** (`getSuppressed()`); a manual `finally` **loses the original error**.
3. **`catch`/`finally` run after resources are closed**; `null` resources are skipped; for your own resource implement `AutoCloseable` with an idempotent `close()`.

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

## Follow-up questions

- **HikariCP reports "Connection is not available, request timed out"?** Usually a connection left open in manual JDBC code; enable `leakDetectionThreshold` to find it.
- **Is it still needed with Spring?** `JdbcTemplate`/JPA manage connections, but streams from `Files.lines` or `repository.streamAll()` must still be closed.
- **Trap:** "The GC will close files/connections." The GC guarantees no timing; OS resources run out before it runs.
