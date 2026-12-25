---
title: "How do you split reads and writes in Spring Boot, and guarantee read-your-writes on replicas?"
level: mid
access: pro
order: 520
subtopic: replication-ha
tier: extended
tags: [replication, spring, read-your-writes]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, database-failover-backup-pitr]
quiz:
  question: "You use `AbstractRoutingDataSource` to pick primary/replica by `readOnly`, but do not wrap it in `LazyConnectionDataSourceProxy`. Result?"
  options:
    - "Every query, writes included, goes to the replica"
    - "No effect; that proxy is only for logging"
    - "The app fails to start because a bean is missing"
    - "The connection is taken before `readOnly` is known, so every query goes to the primary"
  answer: 3
  why: "The transaction grabs a connection as it begins, before the `readOnly` flag is set, so routing always falls back to the primary. The lazy proxy defers getting a connection until the first SQL statement."
  wrong:
    - "When the connection is taken the `readOnly` flag is not set yet, so routing falls back to the default, the primary, not the replica."
    - "This proxy delays taking the connection until the first SQL statement; without it routing picks wrongly. It has nothing to do with logging."
    - "The proxy is optional; without it the app still starts and runs, but read queries never reach the replica."
---

## Short answer

Use an **`AbstractRoutingDataSource`** that picks primary or replica by the transaction's `readOnly`, wrapped in a **`LazyConnectionDataSourceProxy`**. **Read-your-writes**: return the just-written data directly, or **pin to the primary** for a few seconds.

```mermaid
flowchart TD
  T["@Transactional"] --> L["LazyConnectionDataSourceProxy"]
  L --> R["AbstractRoutingDataSource"]
  R -->|"readOnly = true"| RP["Replica"]
  R -->|"write, or just wrote"| P["Primary"]
```

**3 points to say:**

1. Without the lazy proxy everything hits the primary.
2. Just wrote: read the primary.
3. Payments and stock read the primary.

## 1. How is the routing written?

Like bank counters: deposits go to the main counter, enquiries to a side counter; the clerk must know your errand before pointing you to one.

```java
class RoutingDs extends AbstractRoutingDataSource {
  @Override protected Object determineCurrentLookupKey() {
    return TransactionSynchronizationManager.isCurrentTransactionReadOnly()
        ? "replica" : "primary";
  }
}
@Bean @Primary DataSource dataSource(RoutingDs routing) {
  return new LazyConnectionDataSourceProxy(routing);
}
```

## 2. Where does it usually go wrong?

- **No `LazyConnectionDataSourceProxy`**: the transaction grabs a connection **before** the `readOnly` flag is set, so every query hits the primary.
- Forgetting `@Transactional(readOnly = true)`: the `readOnly` flag is off, so the query goes to the primary.
- Marking `readOnly` on a read that decides a write (check balance, then deduct): it reads stale data.
- The replica's DB user can write: misrouting goes unnoticed. Use a read-only user.

## 3. Levels of read-your-writes?

| Approach | Pro | Con |
|---|---|---|
| return the written data in the response | simplest | only helps the next screen |
| pin to the primary for N seconds after writing | easy | N must exceed typical lag |
| carry the log position (LSN/GTID), pick a replica that reached it | precise | track each replica |

## Follow-up questions

- **What is data "going back in time"?** Two reads hit two replicas with different lag; pin each user to one replica.
- **A replica lagging too much?** Remove it from the read pool automatically.
- **Trap:** "`readOnly = true` automatically goes to a replica." Only if you build the routing datasource yourself.
