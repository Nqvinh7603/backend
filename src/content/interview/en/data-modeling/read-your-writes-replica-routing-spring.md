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

`AbstractRoutingDataSource` picks primary or replica from `readOnly`, wrapped in `LazyConnectionDataSourceProxy`. Send users who just wrote to the primary for a few seconds so they see their own data.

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

## 1. Choosing the DataSource from the `readOnly` flag

`@Transactional(readOnly = true)` doesn't send a query to a replica by itself. You write a DataSource that reads the flag and returns the name of the target:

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

Without `LazyConnectionDataSourceProxy`, the transaction takes its connection before Spring sets the `readOnly` flag, so every query goes to the primary. The proxy waits until the first SQL statement to get a connection, and by then the flag is set.

Give the replica a DB user with read permission only. A misrouted write then fails at once.

## 2. Replica lag hides what the user just saved

A user changes an address, reloads, and still sees the old one. The write went to the primary, and the reload read from a replica that hadn't received the change yet. The simplest fix is to return the new data in the response, but that only helps the next screen.

Usually it is better to pin that user to the primary for a few seconds after a write, longer than the replica lag you normally see. For precision, carry the log position (LSN or GTID) and read only from a replica that has reached it.

## 3. Check a balance on the primary before deducting

A balance read from a replica can be out of date, which makes the decision to deduct wrong too. A read that decides a write belongs in the write transaction, without `readOnly`.

## Follow-up questions

- **Why can a reload show older data than the previous load?** The two reads hit replicas with different lag; keep each user on one replica.
- **What if a replica lags too much?** Remove it from the read pool automatically.
- **Trap:** Forgetting `readOnly = true` raises no error; the replica sits idle while the primary carries everything.
