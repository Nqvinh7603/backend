---
title: "What is primary–replica replication, and what bugs does replication lag cause?"
level: junior
access: pro
order: 510
subtopic: replication-ha
tags: [replication, replica-lag]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [read-your-writes-replica-routing-spring, database-failover-backup-pitr, partition-vs-sharding]
quiz:
  question: "A user changes their display name and gets success, but the profile page (read from a replica) shows the old name for a few seconds. Why?"
  options:
    - "The primary has not committed even though it reported success"
    - "Replication lag: the replica has not yet replayed the change from the primary"
    - "Semi-sync is off; with semi-sync, replica reads always see fresh data"
    - "The query cache on the primary still holds the old row"
  answer: 1
  why: "Replicas replay the log some time after the primary, and reads meanwhile see old data. Semi-sync only ensures the log reached the replica, not that it was applied, so it does not remove read lag."
  wrong:
    - "The primary reports success only after it commits; the delay sits on the way from primary to replica."
    - "Semi-sync only guarantees the log reached a replica, not that it was applied, so replica reads can still be stale."
    - "The profile page reads from the replica, so no cache on the primary can affect this result."
---

## Short answer

The primary takes every write and ships its change log to replicas, which replay it and serve reads. The delay between them is replication lag, and reading a replica during that time shows old data.

```mermaid
sequenceDiagram
  participant U as User
  participant P as Primary
  participant R as Replica
  U->>P: UPDATE new name, commit
  P-->>R: binlog/WAL, delayed
  U->>R: SELECT name
  R-->>U: old name
```

**3 points to say:**

1. Replicas help reads, not writes.
2. Lag makes reads see old data.
3. Big batches often cause lag.

## 1. Stale reads from a replica caused by replication lag

A customer changes their name and still sees the old one, yet the name in the database is correct. The `UPDATE` committed on the primary, but the profile page reads a replica that hasn't replayed that row yet.

For the same reason, placing an order and landing on its detail page can give a 404: the primary has the order and the replica doesn't know about it.

## 2. Asynchronous and semi-sync replication

Replication is asynchronous by default. The primary answers as soon as it has written, which is fast, but if it dies at the wrong moment the last few transactions can go with it.

With MySQL's semi-sync, the primary waits until at least one replica has received the log before reporting success, which costs one more network round trip. If the wait is too long (10 seconds by default) it falls back to asynchronous. Receiving the log doesn't mean it has been replayed, so customers can still see the old name with semi-sync on.

For money and orders, that extra round trip is worth paying.

## 3. Large batch jobs increase replication lag

If lag jumps, check the batch job schedule first. Deleting millions of rows in one go, or a large `ALTER TABLE`, makes the replica replay the whole block while later changes queue behind it. Split the job into batches of a few thousand rows and have it pause when lag is high.

## Follow-up questions

- **How do users see their own writes?** Return the data just written, or let that user read from the primary for a few seconds.
- **Which pages should always read the primary?** Payments, cart, balances. News and listings can read replicas.
- **Trap:** Adding replicas to handle write load. Every replica has to replay every write, so the write load doesn't drop.
