---
title: "How do you split reads and writes in Spring Boot, and guarantee read-your-writes on replicas?"
level: mid
access: pro
order: 1150
tags: [replication, spring, read-your-writes]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, database-failover-backup-pitr]
---

## Short answer

Use an `AbstractRoutingDataSource` that picks primary or replica from `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, wrap it in `LazyConnectionDataSourceProxy`, and mark read-only methods with `@Transactional(readOnly = true)`. For read-your-writes: return the just-written data in the response, pin the user to the primary for a few seconds after a write, or carry the write's LSN/GTID with the request and read only from a replica that has replayed up to it.

## Deep dive

### Routing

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

Common mistakes:

- Missing `LazyConnectionDataSourceProxy`: the transaction manager grabs a connection **before** the read-only flag is set, so everything goes to the primary.
- Forgetting `@Transactional`, so routing never kicks in; or marking `readOnly` on a read that drives a write decision (check balance then debit) — it reads stale data.
- The replica DB user has write privileges, so misrouting goes unnoticed; use a read-only user.

### Levels of read-your-writes

| Approach | Pro | Con |
|---|---|---|
| Return written data in the response | simplest | only helps the next screen |
| Pin to primary for N seconds after a write (cookie/session) | easy | N must exceed p99 lag, fails on abnormal lag |
| Carry LSN/GTID, pick a replica past that position | exact | must track each replica's position |

To prevent "time going backwards" (a later read seeing older data than an earlier one), stick each user to one replica (monotonic reads).

## Tips & follow-ups

- Senior point: classify flows by freshness needs — payments and inventory read the primary; feeds and reports read replicas.
- Automatically remove replicas whose lag exceeds a threshold from the read pool.
- Spring Boot (3 and 4 alike) has no built-in read/write splitting; many teams use a proxy (ProxySQL, pgpool, an RDS Proxy reader endpoint) instead of routing in code.
- **Common misconception:** `readOnly = true` automatically goes to a replica — only if you build the routing datasource yourself.
