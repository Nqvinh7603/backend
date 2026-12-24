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

The **primary** takes every write and ships its change log to **replicas**, which replay it and serve reads. **Replication lag** is that delay; while it lasts, reading a replica **shows old data**.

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

## 1. What bugs does lag cause?

Like a branch noticeboard copied from head office: head office just changed it, the branch hasn't copied it yet, so branch readers still see the old version.
- A user changes their name, and the profile page reading a replica **still shows the old name**.
- After creating an order, the detail page **returns 404**.

## 2. How do asynchronous and semi-synchronous differ?

| Type | Commit returns when | Gain | Cost |
|---|---|---|---|
| asynchronous (default) | the primary has written | fast | failover may lose the last few transactions |
| semi-synchronous (semi-sync) | at least one replica **received** the log | no confirmed transaction is lost | one more network round trip |

Semi-sync waits for the replica to **receive**, not **replay**, so read lag remains.

## 3. What makes lag grow?

The usual culprit is a **large transaction** (deleting millions of rows, `ALTER TABLE`): the replica replays the whole block. Lag jumping to 10 minutes at 2 a.m. is almost certainly a batch job: split it into batches of a few thousand rows that pause when lag is high.

## Follow-up questions

- **Making sure users see their own writes?** Return the written data directly, or read from the primary for a few seconds after writing.
- **Which pages should always read the primary?** Payments, cart, balances; news and listings can read replicas.
- **Trap:** "More replicas scale writes." Every replica replays every write, so write load doesn't drop.
