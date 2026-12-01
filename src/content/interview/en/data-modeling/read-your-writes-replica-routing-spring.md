---
title: "How do you split reads and writes in Spring Boot, and guarantee read-your-writes on replicas?"
level: mid
access: pro
order: 520
subtopic: replication-ha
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
---

## Short answer

Use **`AbstractRoutingDataSource`** to pick primary/replica from the transaction's `readOnly` flag, wrapped in **`LazyConnectionDataSourceProxy`**. **Read-your-writes**: return the data you just wrote, **pin to the primary** for a few seconds after a write, or carry an **LSN/GTID** with the request.

```mermaid
flowchart TD
  T["@Transactional"] --> L["LazyConnectionDataSourceProxy"]
  L --> R["AbstractRoutingDataSource"]
  R -->|"readOnly = true"| RP["Replica"]
  R -->|"write, or just wrote"| P["Primary"]
```

**3 points to say:**

1. **`AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy` + `readOnly`**; without the proxy the connection is fetched before readOnly is known, so everything hits the primary; replicas use a **read-only user**.
2. Read-your-writes: **return what you wrote**, **pin to primary**, or **LSN/GTID**; monotonic reads: one user, one replica.
3. Freshness-critical flows (**payments, inventory**) read the primary.

## 1. What does the routing look like?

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

- **No `LazyConnectionDataSourceProxy`**: the transaction manager grabs a connection **before** the read-only flag is set, so everything goes to the primary.
- **No `@Transactional`**: routing never runs.
- **`readOnly` on a read that drives a write** (check a balance, then debit): stale data.
- **The replica's DB user can write**: misrouting goes unnoticed. Use a read-only user.

## 3. What levels of read-your-writes exist?

| Approach | Pro | Con |
|---|---|---|
| Return the written data in the response | Simplest | Only helps the next screen |
| Pin to the primary for N seconds after a write (cookie/session) | Easy | N must exceed p99 lag; wrong when lag spikes |
| Carry LSN/GTID, pick a replica that has reached it | Exact | Must track each replica's position |

## 4. What is "time going backwards"?

A later read shows **older** data than an earlier one, because two replicas lag differently. Prevent it with **monotonic reads**: stick each user to one replica.

## Follow-up questions

- **Does Spring Boot split reads and writes out of the box?** No (neither 3 nor 4); many teams use a proxy (ProxySQL, pgpool, an RDS Proxy reader endpoint) instead of routing in code.
- **What if a replica lags past the threshold?** Drop it from the read pool automatically.
- **Trap:** "`readOnly = true` automatically goes to a replica." Only if you build the routing datasource yourself.
