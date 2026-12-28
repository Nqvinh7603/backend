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
    - "Both fail because they compete for one document"
    - "One succeeds, the other waits until stock comes back"
  answer: 0
  why: "A write to one document is atomic and the condition sits in the filter. The later request sees `stock = 0`, the filter does not match, so it changes nothing."
  wrong:
    - "That only happens when you read `stock` and then write with two separate commands."
    - "There is no error. The losing request just gets `modifiedCount = 0`."
    - "Nothing waits. The app reads `modifiedCount` and reports out of stock."
---

## Short answer

Reading `stock` and then writing takes two commands, and another request can slip in between, so you oversell. Make it one update: the filter requires stock, `$inc` takes it, and the app checks whether any document was modified.

| | Read then write | One update |
|---|---|---|
| Commands | 2 | 1 |
| `stock` check | In the app | In the filter |
| Two requests at once | Both buy | One buys |

**3 points to say:**

1. The condition goes in the filter.
2. A single-document write is atomic.
3. Check `modifiedCount`.

## 1. Race condition when reading stock before decrementing

One keyboard is left. Request A runs `findOne` and sees `stock = 1`. Before A reaches the decrement, request B runs `findOne` and sees 1 as well. Both pass the `if`, both decrement, `stock` ends at -1 and the shop owes a customer a keyboard.

```js
const p = db.products.findOne({ _id: 55 })
if (p.stock >= 1) {
  db.products.updateOne({ _id: 55 }, { $inc: { stock: -1 } })
}
```

## 2. Checking stock inside the update filter

```java
UpdateResult r = mongoTemplate.updateFirst(
    query(where("_id").is(55).and("stock").gte(1)),
    new Update().inc("stock", -1), Product.class);
if (r.getModifiedCount() == 0) throw new OutOfStockException();
```

MongoDB checks the condition and takes the stock in one atomic operation on that document. By the time B arrives `stock` is 0, the filter doesn't match and `modifiedCount` is 0. MongoDB raises no error, so the app has to read that number and report out of stock.

## 3. Taking stock and creating the order in one transaction

Taking stock and creating an order changes two documents, and one update can't cover both. Use a multi-document transaction, which requires a replica set or a sharded cluster and costs more than a single-document write.

`updateMany` is no substitute: it is atomic per document, so if it fails halfway, the documents already changed stay changed.

## Follow-up questions

- **Does `@Version` work too?** Yes, that is optimistic locking. The losing request gets `OptimisticLockingFailureException` and the app retries.
- **Buying 3 at once?** Filter `stock: { $gte: 3 }`, update `$inc: { stock: -3 }`.
- **Trap:** An `if (stock >= 1)` in Java doesn't stop overselling, because the number it holds may already be old when it runs.
