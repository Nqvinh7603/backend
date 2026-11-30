---
title: "How do you split reads and writes in Spring Boot, and guarantee read-your-writes on replicas?"
level: mid
access: pro
order: 520
subtopic: replication-ha
tags: [replication, spring, read-your-writes]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, database-failover-backup-pitr]
---

## Short answer

Use an **`AbstractRoutingDataSource`** that picks primary or replica from `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, wrap it in a **`LazyConnectionDataSourceProxy`**, and mark read-only methods `@Transactional(readOnly = true)`. For **read-your-writes**: return the written data directly, pin the user to the primary for a few seconds after a write, or carry the **LSN/GTID** with the request.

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

## Summary

- `AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy` + `readOnly`.
- Replicas use a read-only user.
- Read-your-writes: return the data, pin to the primary, or LSN/GTID.
- Monotonic reads: one replica per user.
- Freshness-critical flows (payments, stock) read the primary.

## Follow-up questions

- **Does Spring Boot split reads and writes out of the box?** No (neither 3 nor 4); many teams use a proxy (ProxySQL, pgpool, an RDS Proxy reader endpoint) instead of routing in code.
- **What if a replica lags past the threshold?** Drop it from the read pool automatically.
- **Trap:** "`readOnly = true` automatically goes to a replica." Only if you build the routing datasource yourself.
