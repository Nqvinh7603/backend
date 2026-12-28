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

Turn on `leakDetectionThreshold`: when a connection is borrowed past the threshold, HikariCP logs the stack trace of the borrow. If `active` doesn't drop to 0 after traffic stops, you likely have a real leak.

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

## 1. The `active` metric stays above 0 with no traffic

It is midnight, no requests are coming in, and the graph still shows 7 borrowed connections. Each time the code forgets to return one, that number goes up by one, until the pool runs dry and requests start timing out.

| Where to look | With a real leak |
|---|---|
| `hikaricp_connections_active` | stays high after traffic stops |
| `hikaricp_connections_pending` | grows once the pool is empty, then timeouts |
| `pg_stat_activity` | may show `idle in transaction` for a very long time |

Plain `idle` proves nothing, because free connections in the pool show up the same way.

## 2. Getting the stack trace with `leak-detection-threshold`

```properties
# ms, minimum 2000, 0 = off
spring.datasource.hikari.leak-detection-threshold=10000
```

When a connection is held for more than 10 seconds, the log shows `Connection leak detection triggered` with the stack trace of the borrow. The cost is one timer per borrow, so it is fine to leave on in production.

If an `unleaked` line follows, the connection came back. That code holds it for too long, usually because of a long transaction or an HTTP call inside one. A real leak never logs that line.

## 3. Hand-written JDBC that forgets to return connections

- Calling `dataSource.getConnection()` without try-with-resources.
- Not closing the `Stream` from `JdbcTemplate.queryForStream`.
- A thread you created yourself still holding a `Connection` after the request ends.

The other `JdbcTemplate` methods and Spring Data repositories return connections themselves, so check those last.

## Follow-up questions

- **Pool exhausted, 30-second timeouts?** See [Connection is not available](https://steelreed.com/en/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/).
- **What threshold should you set?** About twice the longest legitimate transaction; too low and the log fills with noise.
- **Trap:** Raising `maximumPoolSize` to make the error go away. While the leak is there, a bigger pool only runs dry later.
