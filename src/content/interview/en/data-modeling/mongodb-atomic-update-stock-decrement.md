---
title: "MongoDB: two requests buy the last item at once. How do you stop overselling?"
level: mid
access: pro
order: 830
subtopic: mongodb
tags: [mongodb, nosql, concurrency, atomic-update]
posts: [chon-database-sql-nosql-newsql]
related: [optimistic-locking-version-column, atomic-counters-and-aggregated-metrics, homestay-booking-prevent-double-booking]
quiz:
  question: "`stock = 1`. Two requests run `updateOne({ _id: 55, stock: { $gte: 1 } }, { $inc: { stock: -1 } })` at once. What happens?"
  options:
    - "One request gets `modifiedCount = 1`, the other gets 0; `stock` ends at 0"
    - "Both get `modifiedCount = 1`; `stock` becomes -1"
    - "Both fail because they fight over one document"
    - "One succeeds, the other waits until stock comes back"
  answer: 0
  why: "A write to one document is atomic and the condition sits in the filter. The later request sees `stock = 0`, the filter does not match, so it changes nothing."
  wrong:
    - "That only happens when you read `stock` and then write with two separate commands."
    - "There is no error. The losing request just gets `modifiedCount = 0`."
    - "Nothing waits. The app reads `modifiedCount` and reports out of stock."
---

## Short answer

Reading `stock` and then writing is two steps, so two requests slip in between each other and oversell. Make it **one update**: the condition goes in the filter, `$inc` takes the stock, then check how many documents were modified.

| | Read then write | One update |
|---|---|---|
| Commands | 2 | 1 |
| `stock` check | In the app | In the filter |
| Two requests at once | Both buy | One buys |

**3 points to say:**

1. The condition goes in the filter.
2. A single-document write is atomic.
3. Check `modifiedCount`.

## 1. What is wrong with read then write?

A reads `stock = 1`. B reads `stock = 1` too. Both see stock, both decrement. Two sold, one in stock.

```js
const p = db.products.findOne({ _id: 55 })
if (p.stock >= 1) {
  db.products.updateOne({ _id: 55 }, { $inc: { stock: -1 } })
}
```

## 2. How do you fix it?

```java
UpdateResult r = mongoTemplate.updateFirst(
    query(where("_id").is(55).and("stock").gte(1)),
    new Update().inc("stock", -1), Product.class);
if (r.getModifiedCount() == 0) throw new OutOfStockException();
```

MongoDB finds and changes the document in one atomic operation. The later request sees `stock = 0`, the filter does not match, and nothing changes.

## 3. When is one update not enough?

When several documents must change, such as taking stock and creating the order. Use a multi-document transaction: it needs a replica set or a sharded cluster, and costs more than a single-document write.

`updateMany` is atomic per document, not for the whole batch.

## Follow-up questions

- **Does `@Version` solve it too?** Yes, that is optimistic locking: the losing request gets `OptimisticLockingFailureException` and the app retries.
- **Buying 3 at once?** Filter `stock: { $gte: 3 }`, update `$inc: { stock: -3 }`.
- **Trap:** "An `if (stock >= 1)` in Java is enough." A check in the app runs on a number that is already old.
