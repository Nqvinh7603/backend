---
title: "A report pipeline with $lookup and $group gets slow, then fails on memory: where do you look and what do you fix?"
level: mid
access: pro
order: 860
subtopic: mongodb
tags: [mongodb, nosql, aggregation, performance]
posts: [chon-database-sql-nosql-newsql]
related: [mongodb-compound-index-esr-rule, mongodb-embed-vs-reference, when-to-denormalize-sql-schema]
quiz:
  question: "A report pipeline does `$lookup` into `payments` by `orderId`, then `$match` by date, then `$group`. It slows down as data grows. What do you fix first?"
  options:
    - "Turn on `allowDiskUse` so every stage may write temporary files"
    - "Move `$match` to the start and index `payments.orderId`"
    - "Replace `$group` with `$push` to collect everything into one array"
    - "Add RAM, because the whole pipeline may only use 100 MB"
  answer: 1
  why: "A `$match` at the start of a pipeline can use an index, so fewer documents move on. A `$lookup` with no index on the `foreignField` is likely slow."
  wrong:
    - "The memory error goes away, but it still reads the same documents. Disk is slower still."
    - "`$push` cannot spill to disk, and a document is at most 16 MiB."
    - "100 MB is per stage, not per pipeline. More RAM does not cut the number of documents read."
---

## Short answer

Run `explain("executionStats")` first. Three causes are common: `$match` comes late so the whole collection is scanned, `$lookup` joins on a field with no index, and one stage uses more than 100 MB of memory.

| Sign | Fix |
|---|---|
| `COLLSCAN`, reads many, returns few | `$match` first, add an index |
| Slow `$lookup` | Index on the `foreignField` |
| A stage passes 100 MB | Filter early, allow disk use |

**3 points to say:**

1. `$match` first, so it can use an index.
2. Index the `foreignField`.
3. 100 MB is per stage.

## 1. Put `$match` first and index `createdAt`

This report shows revenue by payment method since the start of December, run with explain:

```js
db.orders.explain("executionStats").aggregate([
  { $match: { createdAt: { $gte: ISODate("2026-12-01") } } },
  { $lookup: { from: "payments", localField: "_id",
               foreignField: "orderId", as: "payment" } },
  { $unwind: "$payment" },
  { $group: { _id: "$payment.method", total: { $sum: "$total" } } }
])
```

Look at the part that reads `orders` first. If `totalDocsExamined` is 2 million while `nReturned` is 500, next to a `COLLSCAN`, then `createdAt` has no index. With one in place you'll see `IXSCAN` and the two numbers move close together.

`$match` has to come first, as it does here. Put it after `$lookup` and every order ever made may get joined before anything is filtered out.

## 2. Index the `foreignField` for `$lookup`

If 500 orders move on, `$lookup` searches by `orderId` 500 times. With no index on that field, each search may scan all of `payments`:

```js
db.payments.createIndex({ orderId: 1 })
```

## 3. The 100 MB memory limit per stage

The limit applies to each stage separately. Past it, the stage writes temporary files to disk, or fails if it isn't allowed to. Since 6.0 the server parameter `allowDiskUseByDefault` sets the default; to allow it for one query, pass `{ allowDiskUse: true }`.

`$push` into an array is the exception: it cannot spill to disk, and the resulting document is at most 16 MiB. Don't collect thousands of rows into one array.

## Follow-up questions

- **What if the report is opened all the time?** Compute it on a schedule into a summary collection and have the report page read only that.
- **Should you embed instead of `$lookup`?** If the data is always read together, yes, and the join goes away.
- **Trap:** `allowDiskUse` only makes the memory error go away. The report still reads the same documents, so it stays slow.
