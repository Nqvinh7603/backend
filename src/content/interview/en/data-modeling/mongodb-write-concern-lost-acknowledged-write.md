---
title: "The app got OK for a write, the primary failed over, and the write is gone: why?"
level: senior
access: pro
order: 870
subtopic: mongodb
tags: [mongodb, nosql, replication, durability]
posts: [chon-database-sql-nosql-newsql]
related: [primary-replica-replication-lag, database-failover-backup-pitr, acid-vs-base-cap-database]
quiz:
  question: "A replica set has 2 data-bearing members and 1 arbiter, and the app sets no write concern. The app gets OK, the primary dies right after, the write is lost. Why?"
  options:
    - "The default read concern `local` stops the write from being stored"
    - "The arbiter keeps a copy of the data but replicates slower than a secondary"
    - "The default `majority` still allows an acknowledged write to roll back"
    - "This set defaults to `w: 1`, so the primary said OK before the secondary had the write"
  answer: 3
  why: "With an arbiter, when the data-bearing members are not more than the voting majority, the default is `w: 1`. A `w: 1` write rolls back if the primary is lost before it replicates."
  wrong:
    - "Read concern only decides what a read can see. It does not change how a write is stored."
    - "An arbiter only votes. It holds no data."
    - "A write acknowledged with `majority` is not rolled back."
---

## Short answer

The write ran with **write concern `w: 1`**: the primary says OK once it has the write itself. If the primary fails before a secondary copies it, the write is **rolled back**. For data you cannot lose, use `w: "majority"`.

| | `w: 1` | `w: "majority"` |
|---|---|---|
| OK is sent when | The primary has it | A majority has it |
| After failover | Can be lost | Not rolled back |
| Speed | Faster | Waits for replication |

**3 points to say:**

1. OK with `w: 1` only means the primary wrote it.
2. A `majority` write is not rolled back.
3. Reads have levels too: `local`, `majority`.

## 1. The default is `majority`, so how was it lost?

Since 5.0 the default write concern is `majority` for most deployments. Two roads still lead to `w: 1`. One: the code or the connection string sets `w=1` for speed. Two: the set has an arbiter. With 2 data-bearing members and 1 arbiter, the default is `w: 1`.

```js
db.payments.insertOne(
  { orderId: 1001, amount: 250000 },
  { writeConcern: { w: "majority", wtimeout: 5000 } }
)
```

## 2. Where does read concern come in?

The default read concern is `local`: a read can return data that has not reached a majority, so it may be rolled back later. The app sees an order, sends an email, then the order is gone. `majority` returns only majority-committed data.

## 3. What about reading from secondaries?

The default read preference is `primary`. Moving reads to secondaries to spread load means a read can return stale data.

## Follow-up questions

- **So use `majority` everywhere?** For money and orders, yes. Logs or view counts can use `w: 1` for speed and accept losing a few.
- **Does the write get undone when `wtimeout` passes?** No. The app gets an error, but data already written stays. Treat the result as unknown and make the retry idempotent.
- **Trap:** "We have a replica set, so no data loss." A replica set only keeps copies. Whether a write survives depends on its write concern.
