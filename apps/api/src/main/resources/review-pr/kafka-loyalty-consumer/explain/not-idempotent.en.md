# Awarding points is not protected against duplicates

Kafka delivers at least once: if the consumer finishes a record but has not committed yet, a rebalance or restart reads it again; producer retries can also write an event twice. `addPoints(customerId, amount)` takes no event or order id, so every redelivery adds the points again. A rebalance during peak hours means hundreds of customers credited twice.

Fix: pass the `eventId` (or `orderId`) down and insert it into a `processed_event` table keyed by that id, in the same transaction as the points update. A duplicate key means skip. Alternative: a points ledger with `unique (order_id)`, with the balance derived from the ledger.
