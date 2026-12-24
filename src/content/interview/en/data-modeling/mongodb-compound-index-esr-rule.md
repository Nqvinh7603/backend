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

Follow **ESR**: Equality fields first, then the Sort field, then the Range field. With the range before the sort, MongoDB may have to sort in memory.

| Position | Kind | Example |
|---|---|---|
| 1 | Equality | `status: "PAID"` |
| 2 | Sort | `createdAt: -1` |
| 3 | Range | `total: { $gte: 500000 }` |

**3 points to say:**

1. Equality, Sort, Range.
2. Range before sort: likely an in-memory sort.
3. Check with `explain("executionStats")`.

## 1. How does it apply to a real query?

```js
db.orders.find({ status: "PAID", total: { $gte: 500000 } })
         .sort({ createdAt: -1 })

db.orders.createIndex({ status: 1, createdAt: -1, total: 1 })
```

In the index, `PAID` orders sit next to each other, already ordered by `createdAt`. MongoDB reads them in that order and does not sort again.

## 2. What if the range comes before the sort?

With `{ status: 1, total: 1, createdAt: -1 }`, matching orders are ordered by `total`, not by `createdAt`. MongoDB has to collect the results and sort them in memory.

Put the range before the sort only when the range is very selective.

## 3. How do you read explain?

```js
db.orders.find(filter).sort({ createdAt: -1 }).explain("executionStats")
```

- `COLLSCAN`: a scan of the whole collection. `IXSCAN`: an index scan.
- A `SORT` stage: an in-memory sort.
- `totalKeysExamined` and `totalDocsExamined` close to `nReturned` is good.

## Follow-up questions

- **Is `$in` equality or range?** With a sort: a short list behaves like equality, a list of about 200 items or more like a range. The threshold may change between versions.
- **Can an aggregation use an index?** Yes, when `$match` is at the start of the pipeline.
- **`@Indexed` is there, so why still `COLLSCAN`?** Since Spring Data MongoDB 3.0, index creation from annotations is off by default. Set `spring.data.mongodb.auto-index-creation` or create the index yourself.
- **Trap:** "The most selective field goes first." ESR orders fields by the kind of condition, not by selectivity.
