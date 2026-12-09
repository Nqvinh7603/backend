# Records have no key, so one order's events land on different partitions

`new ProducerRecord<>(topic, payload)` sends a null key. With a null key the producer uses the sticky partitioner: each batch goes to whichever partition it picked, so `OrderCreated`, `OrderPaid` and `OrderCancelled` for order 1042 can end up on three partitions. Kafka only orders records within one partition, and the consumer group reads partitions in parallel, so shipping can process `OrderCancelled` before `OrderPaid` and ship a cancelled order. The careful `ORDER BY id` in the relay is lost the moment the records leave it.

Fix: key every record by its aggregate: `new ProducerRecord<>(event.getTopic(), event.getAggregateId(), event.getPayload())`. All events of one order then hash to one partition and arrive in the order the relay sent them; `enable.idempotence: true` keeps retries from reordering them.
