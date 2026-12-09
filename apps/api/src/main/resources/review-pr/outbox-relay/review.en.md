**Request changes.** The outbox write side is right, but this relay gives up the guarantee the outbox exists for: a row can be marked `SENT` for an event Kafka never stored.

**Blocking**
- `OutboxRelay.java:48` and `:49`: `send()` is asynchronous and its future is ignored; the row is marked `SENT` and committed before any ack, so a broker outage or a killed pod loses events for good.

**Should fix**
- `OutboxRelay.java:36`: the job runs on all 3 pods with no lock or claim; overlapping runs publish the same rows twice or three times, interleaved.
- `OutboxRelay.java:44` and `:45`: no record key; one order's events spread over partitions and are consumed out of order.
- `OutboxRepository.java:11`: unbounded query; after a Kafka outage one run loads the whole backlog into one transaction.

**What's good**
- Producer config is right (`acks: all`, idempotence, max 5 in flight), and each record carries an `event-id` header consumers can dedupe on.
- Rows are read in id order and the purge job keeps the table bounded.

**Tests to add**
- Testcontainers Kafka + Postgres: stop the broker, run the relay, wait past `delivery.timeout.ms`; assert the rows are still `PENDING` and get published after the broker restarts.
- Run two relay instances against the same table: assert every `event-id` appears exactly once on the topic.
