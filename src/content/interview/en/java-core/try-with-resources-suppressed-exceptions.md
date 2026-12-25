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

try-with-resources **calls `close()` for you** when the block ends, **whether it succeeded or failed**. If both the body and `close()` fail, **the original error is kept**.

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

## 1. How do you write it?

Like a self-closing door: it shuts when you leave the room, even if you ran out because of a fire.

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    ps.executeQuery();
}   // closes ps, then c, even if executeQuery fails
```

## 2. What was wrong with the old `finally` way?

```java
try { read(in); }
finally { in.close(); }  // if close() fails, the read() error is lost
```

The log only says "close failed" and the real cause is gone. try-with-resources keeps the original error as the main one.

## 3. What do you need for your own resource?

- Implement `AutoCloseable` and write `close()`.
- `close()` should be safe to call more than once.
- A `null` resource is skipped, `close()` is not called.

## Follow-up questions

- **"Connection is not available, request timed out"?** Usually a connection someone forgot to close; enable HikariCP's `leakDetectionThreshold` to find it.
- **Still needed with Spring?** `JdbcTemplate` closes connections, but a stream from `Files.lines` must still be closed.
- **Trap:** "The GC will close files and connections." Nobody knows when GC runs; resources run out first.
