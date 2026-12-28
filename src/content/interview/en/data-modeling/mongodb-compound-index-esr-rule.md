---
title: "MongoDB: a query has an equality filter, a sort and a range. How do you order the fields of a compound index?"
level: mid
access: pro
order: 850
subtopic: mongodb
tags: [mongodb, nosql, index, explain]
posts: [chon-database-sql-nosql-newsql]
related: [composite-index-leftmost-prefix, explain-vs-explain-analyze, how-to-choose-indexes]
quiz:
  question: "A query filters `status` by one value, filters `total` by a range and sorts by `createdAt`. Which compound index follows the ESR rule?"
  options:
    - "`{ total: 1, status: 1, createdAt: -1 }`"
    - "`{ createdAt: -1, total: 1, status: 1 }`"
    - "`{ status: 1, total: 1, createdAt: -1 }`"
    - "`{ status: 1, createdAt: -1, total: 1 }`"
  answer: 3
  why: "ESR: the equality field (`status`) first, the sort field (`createdAt`) next, the range field (`total`) last. Results come out in order, with no in-memory sort."
  wrong:
    - "The range field comes first, before both the equality field and the sort field."
    - "The sort field comes before the equality field: not the ESR order."
    - "The range comes before the sort, so MongoDB may have to sort in memory."
---

## Short answer

Follow ESR: Equality fields, then the Sort field, then the Range field. With the range before the sort, MongoDB may have to sort in memory.

| Position | Kind | Example |
|---|---|---|
| 1 | Equality | `status: "PAID"` |
| 2 | Sort | `createdAt: -1` |
| 3 | Range | `total: { $gte: 500000 }` |

**3 points to say:**

1. Equality, Sort, Range.
2. Range before sort: likely an in-memory sort.
3. Check with `explain("executionStats")`.

## 1. Building a compound index in ESR order

An admin page needs `PAID` orders of 500,000 or more, ordered by creation date. The query and the index that goes with it:

```js
db.orders.find({ status: "PAID", total: { $gte: 500000 } })
         .sort({ createdAt: -1 })

db.orders.createIndex({ status: 1, createdAt: -1, total: 1 })
```

In this index the `PAID` orders form one continuous run, already ordered from newest to oldest. MongoDB walks along it and skips orders under 500,000 right there in the index. Results come out in order, so nothing needs sorting.

## 2. Range before sort causes an in-memory sort

With `{ status: 1, total: 1, createdAt: -1 }`, the `PAID` run is ordered by amount instead. MongoDB can jump straight to 500,000, but the creation dates are mixed up, so it has to collect every result and sort in memory.

This order is still worth using when the range is very selective: with a few dozen orders left, the sort hardly matters.

## 3. Checking the index with `explain`

```js
db.orders.find(filter).sort({ createdAt: -1 }).explain("executionStats")
```

A `SORT` stage means an in-memory sort. `COLLSCAN` is a scan of the whole collection, `IXSCAN` goes through an index. Then compare `totalKeysExamined` and `totalDocsExamined` with `nReturned`: the closer they are, the less was read for nothing.

## Follow-up questions

- **Is `$in` equality or range?** With a sort, a short list is treated like equality and a list of about 200 items or more like a range. The threshold may change between versions.
- **Can an aggregation use an index?** Yes, when `$match` is at the start of the pipeline.
- **`@Indexed` is there, so why still `COLLSCAN`?** Since Spring Data MongoDB 3.0, index creation from annotations is off by default. Set `spring.data.mongodb.auto-index-creation` or create the index yourself.
- **Trap:** Putting the most selective field first out of habit. ESR goes by the kind of condition; going by selectivity can easily bring back a `SORT` stage.
