---
title: "You suspect a connection leak. How do you find the code that never returns its connection with HikariCP?"
level: mid
access: pro
order: 630
subtopic: connection-pool
tier: extended
tags: [connection-pool, hikaricp, connection-leak, troubleshooting]
posts: [connection-pool-hikaricp]
related: [hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing, try-with-resources-suppressed-exceptions]
quiz:
  question: "The log shows `Connection leak detection triggered`, then seconds later `Previously reported leaked connection ... was returned to the pool (unleaked)`. What does it mean?"
  options:
    - "The pool is broken and the app must be restarted"
    - "Not a real leak: the connection was held past the threshold and then returned; look at the code that holds it long"
    - "Two connections leaked and one recovered by itself"
    - "The database closed the connection, so HikariCP created a new one"
  answer: 1
  why: "Leak detection only measures how long a connection is borrowed. Being returned later means the code held it too long (a long transaction, an HTTP call inside), not that it forgot to close. A real leak never logs the unleaked line."
  wrong:
    - "The pool is working fine. This is only a warning about hold time, and the connection came back."
    - "Both log lines are about the same connection: flagged first, then returned to the pool."
    - "`unleaked` means the app code returned the connection to the pool; it has nothing to do with the database closing it."
---

## Short answer

Turn on **`leakDetectionThreshold`**: when a connection is borrowed longer than the threshold, HikariCP logs the **stack trace where it was borrowed**. **`active` not dropping to 0** after traffic stops means a real leak.

```mermaid
flowchart TD
  B["Code borrows a connection"] --> T{"Held past the threshold?"}
  T -->|"no"| OK["Returned normally"]
  T -->|"yes"| W["WARN + stack trace of the borrow"]
  W --> R{"Returned later?"}
  R -->|"yes: unleaked"| S["Held too long, not a leak"]
  R -->|"never"| L["Real leak: fix the borrow site"]
```

**3 points to say:**

1. Set the threshold above the longest legitimate hold.
2. The stack trace points at the exact borrow line.
3. Tell a real leak from a long hold.

## 1. Turning it on

Like a library writing down who borrowed a book: when it is overdue, you know who has it.

```properties
# ms, minimum 2000, 0 = off
spring.datasource.hikari.leak-detection-threshold=10000
```

It is cheap (one timer per borrow) and safe to run in production.

## 2. Where leaks usually are

- Calling `dataSource.getConnection()` without try-with-resources.
- A `Stream<T>` returned from a repository that is never closed.
- A hand-made thread still holding a `Connection` after the request ends.

`JdbcTemplate` and Spring Data repositories return connections themselves; leaks are almost always in hand-written JDBC.

## 3. Checking with metrics

| Metric | Real leak |
|---|---|
| `hikaricp_connections_active` | stays high after traffic stops |
| `hikaricp_connections_pending` | grows, then timeouts |
| `pg_stat_activity` | connections from the app `idle` for a very long time |

## Follow-up questions

- **Pool exhausted, 30-second timeouts?** See [Connection is not available](https://steelreed.com/en/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/).
- **What threshold?** About twice the longest legitimate transaction; too low and the log fills with noise.
- **Trap:** raising `maximumPoolSize` to make the error go away. With a real leak a bigger pool just runs dry later.
