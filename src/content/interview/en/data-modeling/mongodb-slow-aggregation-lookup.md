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

Run `explain("executionStats")` first. Three causes are common: `$match` comes late so it **scans the whole collection**, `$lookup` joins on a field **with no index**, and one stage uses more than **100 MB** of memory.

| Sign | Fix |
|---|---|
| `COLLSCAN`, reads many, returns few | `$match` first, add an index |
| Slow `$lookup` | Index on the `foreignField` |
| A stage passes 100 MB | Filter early, allow disk use |

**3 points to say:**

1. `$match` first, so it can use an index.
2. Index the `foreignField`.
3. 100 MB is per stage.

## 1. How do you read the explain output?

```js
db.orders.explain("executionStats").aggregate([
  { $match: { createdAt: { $gte: ISODate("2026-12-01") } } },
  { $lookup: { from: "payments", localField: "_id",
               foreignField: "orderId", as: "payment" } },
  { $unwind: "$payment" },
  { $group: { _id: "$payment.method", total: { $sum: "$total" } } }
])
```

Compare three numbers: `totalKeysExamined`, `totalDocsExamined`, `nReturned`. Reading 2 million documents to return 500 means an index is missing. `COLLSCAN` is a full collection scan, `IXSCAN` follows an index.

## 2. How do you fix the `$lookup`?

Index the joined field: `db.payments.createIndex({ orderId: 1 })`. And filter with `$match` first, so fewer documents enter the `$lookup`.

## 3. What does the 100 MB limit mean?

Each stage may use 100 MB of memory. Past that, the stage writes temporary files to disk, or fails if it is not allowed to. Since 6.0 the server parameter `allowDiskUseByDefault` sets the default. For one query, pass `{ allowDiskUse: true }`.

`$push` into an array cannot spill to disk. A document is at most 16 MiB, so do not collect thousands of rows into one array.

## Follow-up questions

- **What if the report is opened all the time?** Compute it on a schedule into a summary collection. The report page only reads that collection.
- **Should you embed instead of `$lookup`?** If the data is always read together, embed it in the document and skip the join.
- **Trap:** "Turn on `allowDiskUse` and it is fixed." The error goes away but it stays slow: it reads the same number of documents. Filtering early and adding the index is the real fix.
