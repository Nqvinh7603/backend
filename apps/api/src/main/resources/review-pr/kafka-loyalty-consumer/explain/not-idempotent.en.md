# Awarding points is not protected against duplicates or concurrent writes

Even with offsets committed after processing, a record can arrive again: the consumer finished it but had not committed when a rebalance or restart happened, or the sender retried without idempotence (the Kafka producer enables it by default since 3.0, but order-service may configure otherwise). `addPoints(customerId, amount)` takes no event or order id, so every redelivery adds the points again.

There is also a lost update: `account.addPoints(points)` reads the points into Java, adds, and Hibernate writes an absolute value. Two events for the same customer running in parallel (the executor's 8 threads, or two partitions) both read 100 points and both write 100 + x: one award is lost.

Fix: pass the `eventId` (or `orderId`) down and insert it into a `processed_event` table keyed by that id, in the same transaction as the points update; a duplicate key means skip. Add points with one atomic statement, `update loyalty_account set points = points + :delta where customer_id = :id` (or a `@Version` column with retry). Alternative: a points ledger with `unique (order_id)`, with the balance derived from the ledger.
