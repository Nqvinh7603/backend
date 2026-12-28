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

The write ran with write concern `w: 1`: the primary says OK once it has the write itself. If the primary dies before a secondary copies it, the write is rolled back.

| | `w: 1` | `w: "majority"` |
|---|---|---|
| OK is sent when | The primary has it | A majority has it |
| After failover | Can be lost | Not rolled back |
| Speed | Faster | Waits for replication |

**3 points to say:**

1. OK with `w: 1` only means the primary wrote it.
2. A `majority` write is not rolled back.
3. Reads have levels too: `local`, `majority`.

## 1. The 250,000 payment existed only on the primary

`insertOne` for order 1001 finishes on the primary, the app gets OK and tells the customer they have paid. Right after that the primary dies. The secondary that takes over never received this payment, so when the old machine comes back it has to remove it to match.

Wait for a majority, and the payment survives the failover:

```js
db.payments.insertOne(
  { orderId: 1001, amount: 250000 },
  { writeConcern: { w: "majority", wtimeout: 5000 } }
)
```

## 2. A set with an arbiter falls back to `w: 1`

Since MongoDB 5.0 most deployments default to `majority`. A set with 2 data-bearing members and 1 arbiter defaults to `w: 1`, because the arbiter only votes and holds no data. Also search the code and the connection string for `w=1`.

## 3. The app reads the order, sends the email, then the order is gone

The default read concern is `local`, which can return data that is later rolled back. With `majority` you only read what a majority has confirmed. Reading from secondaries to spread load can also return stale data.

## Follow-up questions

- **So use `majority` everywhere?** For money and orders, yes. Losing a few log lines or view counts is fine, so `w: 1` works there and is faster.
- **Does the write get undone when `wtimeout` passes?** No. The app gets an error but data already written stays. Treat the result as unknown and make the retry idempotent.
- **Trap:** Assuming a replica set means no data loss. A copy only saves what has already reached it.
