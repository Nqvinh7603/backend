---
title: "Kafka in practice (2): dual writes, exactly-once and message ordering"
description: "The dual write between a database and Kafka (why emitting first or wrapping in a DB transaction both fail, the transactional outbox with Debezium), exactly-once for Kafka-to-Kafka flows and for flows that write to a database, and keeping message order from producer to consumer."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, dual-write, transactional-outbox, exactly-once, message-ordering, debezium]
---

> **Kafka problems and patterns** series: [1. Partition count, large messages, lag and long-running tasks](/en/posts/kafka-so-partition-lag-va-tac-vu-dai) · **2. Dual writes, exactly-once and message ordering**

The three hardest questions of any messaging system: writing to the DB and publishing an event without drift, processing each message exactly once, and keeping order. This post answers each with Kafka's concrete mechanisms and their limits. The idempotent consumer and producer are covered in [Idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan).

:::summary
- No transaction spans both a DB and Kafka; writing the DB then publishing will sometimes diverge.
- Two writes into Kafka: a Kafka transaction. DB + Kafka: a transactional outbox with CDC.
- Kafka's exactly-once only covers Kafka → Kafka; with side effects, at-least-once + an idempotent consumer.
- At-least-once: producer `acks=all` + retries + idempotence; consumer commits **after** processing.
- Kafka only orders within a partition: same key + idempotent producer + sequential processing.
- Trap #1: believing "Kafka has exactly-once" means emails, transfers or DB writes happen once too.

**Picture it:** an outbox is a shipping slip stapled to the invoice: payment and slip happen together, the courier (CDC) collects later and may deliver twice.
:::

::::sheet
### What a dual write is
A **dual write** is one operation that must write to two places, where both must succeed or neither. Two writes into Kafka are handled by a **Kafka transaction**; DB plus Kafka have no shared transaction.

- Write DB, then send: the send fails, the DB already changed
- Send, then write DB: the DB fails, the event is out
- `@Transactional` around `send()`: commit fails, event still sent

### Transactional outbox
Write the state and a row into an **`outbox`** table in the **same** DB transaction; **CDC** (Debezium reading the WAL) pushes that row to Kafka. The price: latency and at-least-once.

```mermaid
flowchart TD
  S["Service"] -->|"one transaction"| DB["balance table + outbox table"]
  DB -->|"CDC reads the WAL"| K["Kafka topic"]
  K --> C["Idempotent consumer"]
```

### Exactly-once, stated correctly
Kafka's exactly-once only covers **Kafka → Kafka** flows (writing to Kafka plus committing offsets). Flows with side effects, like DB writes or emails, are **at-least-once + an idempotent consumer**.

| Flow | Approach |
| --- | --- |
| Kafka → Kafka | Kafka transaction |
| Kafka → DB, email | At-least-once + idempotent |

### Not losing messages
At-least-once takes both ends. The producer loses messages without retries or when the leader dies before followers copy; the consumer loses them by **committing before processing**.

- Producer: `acks=all`, idempotence on, retries
- Topic: RF 3, `min.insync.replicas=2`
- Consumer: commit after processing, fixed `group.id`
- Block duplicates: unique constraint or overwrite

### Message ordering
Kafka only keeps order **within one partition**. Most problems need order per order or per user only: give them the same **key** so they share a partition.

```java
// key = orderId: all events of an order, one partition
kafkaTemplate.send("orders", order.id(), event);
// consumer: process sequentially per partition,
// check a version to drop stale late events
```

### Remember
- No shared transaction spans the DB and Kafka.
- DB + Kafka: use a transactional outbox.
- Exactly-once only covers Kafka → Kafka.
- End-to-end order: same key, idempotent producer, sequential processing.
### Interview points
- Wrap `send()` in a DB transaction? → No; Kafka doesn't join DB transactions.
- Exactly-once exists, why idempotent? → The DB write is outside Kafka's transaction.
- Outbox downsides? → Extra latency, a growing table, only at-least-once.
### Common mistakes
- Believing "Kafka exactly-once" means emails or transfers happen only once.
- Committing the offset before processing; the consumer dies, the message is lost.
- Sending without a key and expecting one order's events in order.
::::


## 1. Dual writes: two kinds

**Key idea:** one process writing to two places, needing both or neither; DB + Kafka have no shared transaction.

| Kind | Example | Handled by |
| --- | --- | --- |
| United | Writing topics `orders` and `audit` | **Kafka transactions** (since 0.11) |
| Separate | Saving to the DB, then publishing to Kafka, an email service… | No shared transaction; the most common case |

Example: deduct the balance in the DB, then publish `BillPaid`. If the service dies between the steps, the money is gone but the bill is never marked paid.

::::deep[Why dual writes are dangerous]
- Early Kafka had no way to roll back a successful write.
- Two unrelated systems can't share a transaction.
- The failure is rare, but the damage is serious and very hard to detect and repair.
::::

## 2. Two fixes that don't work

**Key idea:** reordering or wrapping in a DB transaction only moves the failure.

| Approach | Fails when |
| --- | --- |
| Emit first, save later | Dies between steps: the event is out, the state unchanged (an unpaid bill marked paid) |
| `BEGIN`, save, emit, `COMMIT` | Emit succeeds but `COMMIT` fails: the DB rolls back, the event is out; the transaction is also held open while waiting on Kafka |

:::pitfall[`@Transactional` around `kafkaTemplate.send()` doesn't make two writes atomic]{level=mid}
`send()` inside a `@Transactional` method only sends the event **while** the transaction is open; if the commit fails, the event is still in Kafka. `@TransactionalEventListener(phase = AFTER_COMMIT)` fails the other way: die before sending and the event is lost.
:::

## 3. Four ways out, and the transactional outbox

**Key idea:** the outbox is the most straightforward choice for DB + Kafka; several services changing data together need a saga ([distributed transactions: 2PC, saga, outbox](/en/posts/distributed-transaction-saga-2pc-outbox)).

| Pattern | Idea | Verdict |
| --- | --- | --- |
| Listen to yourself | Only publish; the service consumes its own event to update the DB | A read right after a write doesn't see it |
| Event sourcing | Events are the source of truth | Powerful but complex |
| CDC on business tables | Debezium reads the WAL of the `balance` table | Events are "row changes", not business events |
| Transactional outbox | Write state + an `outbox` row in the **same** transaction; CDC publishes the event | You control the event; the cost is latency and at-least-once |

```mermaid
flowchart LR
  H[Handler] -->|1 BEGIN: UPDATE balance + INSERT outbox, COMMIT| DB[(PostgreSQL)]
  DB -->|2 WAL stream| CDC[Debezium on Kafka Connect]
  CDC -->|3 publish event| T[(topic bill-events)]
```

The outbox table stores **already-encoded bytes** so the connector can push them straight to Kafka:

```sql
CREATE TABLE outbox (
  id         uuid PRIMARY KEY,
  topic      varchar(255) NOT NULL,
  key        bytea,          -- e.g. account_id, decides partition and order
  value      bytea NOT NULL, -- serialized event (Avro/Protobuf/JSON)
  headers    bytea,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

| Cost of the outbox | Detail |
| --- | --- |
| Latency | An extra WAL-reading step, usually tens to hundreds of ms |
| Growing table | Slows the DB if never cleaned |
| At-least-once | The connector may republish after a restart; consumers must be idempotent |

:::tradeoff[Outbox or CDC directly on business tables]{level=senior}
**Direct CDC** needs no change to write code and suits syncing to search or a data warehouse, but events expose the table structure. **The outbox** costs a table, and in return the event is a stable business contract. Between services, I pick the outbox.
:::

::::deep[Running an outbox: ordering, cleanup, polling relay]
- **Ordering**: Debezium reads the WAL in commit order and uses the `key` column as the Kafka key, so one account's events land in one partition in commit order. Two concurrent transactions for the same account are ordered by commit, so lock the account row if business order matters.
- **Cleanup**: Debezium reads the WAL, not the table, so you can `INSERT` and then `DELETE` in the same transaction: the WAL still has the insert to emit, and the table stays nearly empty. Alternatives: delete rows older than N hours in batches, or partition the table by day and drop old partitions.
- **Debezium Outbox Event Router**: a ready-made SMT (single message transform) that reads columns like `aggregatetype`, `aggregateid`, `payload` and routes to the matching topic.
- **Polling relay** (no CDC): a job runs `SELECT ... WHERE published_at IS NULL ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED`, sends to Kafka, then sets `published_at`. Easier to set up, but more DB load, latency equal to the poll interval, and several parallel relays can reorder events.
- **MySQL/TiDB**: Debezium reads MySQL's binlog; TiDB has TiCDC, which ships straight to Kafka.
::::

::::deep[The four patterns and the outbox in detail]
- The outbox only keeps **one** service's DB and Kafka in step.
- Listen to yourself: state updates late; rarely practical. Event sourcing: state is rebuilt from events, hard error handling, fits only some problems. CDC on business tables: simple.
- Keep the outbox table simple; the connector doesn't need to understand the event.
- Tooling: Debezium as the connector, Kafka Connect to run it, Strimzi to manage it on Kubernetes.
- Direct CDC: renaming a column breaks consumers, and one business operation touching three tables becomes three separate events. The outbox costs a line of code per write; you name and version the event.
::::

## 4. Exactly-once: two kinds of flow

**Key idea:** exactly-once doesn't come from one setting but from combining mechanisms, depending on whether the flow is Kafka → Kafka or has side effects.

```mermaid
flowchart LR
  A[(topic A)] --> S0[stage 0]
  S0 --> B[(topic B)]
  B --> S1[stage 1]
  S1 -->|side effect| DB[(DB)]
```

| Flow | Example | How to get exactly-once |
| --- | --- | --- |
| Aggregation flow | topic A → stage 0 → topic B | Kafka transaction: write output + commit input offsets in one transaction; read with `isolation.level=read_committed` |
| Sink flow (common) | topic B → stage 1 → DB | **at-least-once (lose nothing) + an idempotent consumer (drop duplicates)** |

::::deep[Kafka transactions for consume-transform-produce]
```java
producer.initTransactions(); // a stable transactional.id per instance
while (running) {
  var records = consumer.poll(Duration.ofMillis(200));
  if (records.isEmpty()) continue;
  producer.beginTransaction();
  try {
    for (var r : records) producer.send(new ProducerRecord<>("topic-b", r.key(), transform(r.value())));
    producer.sendOffsetsToTransaction(nextOffsets(records), consumer.groupMetadata());
    producer.commitTransaction();
  } catch (ProducerFencedException e) {
    throw e; // another instance has our transactional.id: stop for good
  } catch (KafkaException e) {
    producer.abortTransaction(); // then seek back to the committed offsets and reprocess
  }
}
```

- **Fencing**: a stable `transactional.id` lets the broker block "zombies" (old instances not quite dead) using an epoch.
- **Downstream consumers** must set `isolation.level=read_committed`, or they still see data from aborted transactions.
- **Limits**: it only covers writes to Kafka and offsets. API calls, DB writes or emails inside `transform` can still repeat on abort and reprocessing. Kafka Streams turns this on with `processing.guarantee=exactly_once_v2`.
::::

::::deep[Why several mechanisms are needed]
- Flaky networks, consumer crashes and retries all create duplicates in an event pipeline.
- The sink flow has side effects outside Kafka, so Kafka transactions don't cover it.
- You often see "at-least-once + at-most-once"; more precisely, lose nothing at every hop, and make every repeated processing step have no extra effect.
::::

### 4.1. Lose nothing on the producer side

**Key idea:** retries, `acks=all` and idempotence.

| Setting | Note |
| --- | --- |
| `retries` | Default `Integer.MAX_VALUE` since Kafka 2.1; tune `delivery.timeout.ms` (120 seconds) instead of counting attempts |
| `acks=all` | Every in-sync replica has the record; pair with `min.insync.replicas=2` on RF 3 |
| `enable.idempotence=true` | Default since 3.0; drops retry duplicates, keeps order |

::::deep[When the producer loses messages]
- Producers lose messages when a send fails on the network without a retry, or the leader dies before followers copy.
- A common recommendation is `retries` 30; the real retry window is bounded by `delivery.timeout.ms` (default 120 seconds).
- `acks=all`: the leader acknowledges only after every in-sync replica has the record.
- Idempotence keeps order within the partition.
::::

### 4.2. Lose nothing on the consumer side

**Key idea:** commit after processing, keep `group.id` stable.

Auto-commit is only safe when processing runs synchronously in the poll loop: it commits the previous batch's offsets on the next `poll()`. Hand records to another thread and keep polling, and it commits unfinished records. Spring Kafka disables auto-commit by default (see the [configuration post](/en/posts/cau-hinh-kafka-theo-muc-tieu)).

::::deep[When the consumer loses messages]
- Consumers lose messages by committing before processing finishes, or by using a new group on every start.
- A common recommendation is to enable auto-commit; that's only right for synchronous processing.
- Spring Kafka lets the container commit after the listener.
::::

### 4.3. Idempotent consumer

**Key idea:** at-least-once guarantees duplicates; a consumer with side effects must be idempotent.

- **Harmless overwrite**: `UPDATE order SET status = 'PAID'` run twice is still correct; add a version condition so an old event can't overwrite a newer one.
- **Deduplicate**: a unique constraint on `request_id`, skip duplicate inserts, in the same transaction as the side effect.

:::pitfall[Kafka's exactly-once doesn't cover external side effects]{level=senior}
`enable.idempotence` stops duplicates **in the Kafka log**, Kafka transactions stop duplicates **across Kafka topics**. A consumer that dies after the DB write but before committing the offset gets that record again; every sink with real effects still needs application-level idempotency.
:::

::::deep[Idempotent consumer details]
- With harmless overwrites, watch for an old event arriving late and overwriting a newer one.
- Deduplicate: every message has an ID (a UUID or a business ID); the transactions table has a unique constraint, and a duplicate insert is caught and skipped.
- Nothing in Kafka knows you wrote to a DB or called a payment gateway.
- Details (a `processed_message` table, how long to keep it, duplicates from a producer generating a new message) are in [Idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan).
::::

## 5. Message ordering

**Key idea:** Kafka only guarantees order within one partition; most problems need only a partial order, so use the key.

| | Total order | Partial order |
| --- | --- | --- |
| What you know | The order of every event | The order of related events |
| In Kafka | A topic with **one** partition, no parallelism | Same key → same partition; usually enough |

Don't order by `created_at` from many machines: clocks drift and can go backwards. Use sequence numbers, versions, or offsets.

| Hop | Condition for end-to-end order |
| --- | --- |
| 1. Producer | Same key → same partition; `enable.idempotence=true` so retries don't reorder |
| 2. Broker | Order within a partition is offset order |
| 3. Consumer | One consumer per partition; sequential per key, no thread pool |

:::tradeoff[Per-key ordering or high parallelism in the consumer]{level=senior}
Sequential per partition is simplest, but throughput is capped by the partition count. Parallelism **per key** (the Confluent Parallel Consumer) adds concurrency at the cost of managing offsets yourself. I start sequential and switch only when measurements say so.
:::

::::deep[Things that silently break ordering]
- **Adding partitions**: keys move, and a key's new events can be processed before old ones still sitting in the old partition.
- **Non-blocking retry topics** (`@RetryableTopic`): the failed record takes a detour and later records with the same key overtake it. For order-sensitive events, use blocking retries then a DLT.
- **Several producers for one key** (two instances emitting events for one order): the order between them is arrival order at the broker, not business order. Give each aggregate one owner, or attach a version.
- **Defense at the consumer**: store the last applied version per aggregate and drop events with a version less than or equal to it. That handles both duplicates and reordering.
::::

::::deep[More on ordering]
- Order matters: in a game, the sequence "up, jump, turn left" decides the state; for an order, "placed, paid, shipped, delivered" is its lifecycle.
- A distributed system without a global clock can only offer partial order; one player's actions don't relate to another's.
- With idempotence off and `max.in.flight.requests.per.connection > 1`, a later batch can land before one being retried.
- One consumer per partition in the group; dumping records into a thread pool loses order.
- Per-key parallelism: one queue per key within a partition, keeping per-key order; only commit up to an offset whose predecessors are all done.
::::

## 6. Request-reply over Kafka

**Key idea:** Kafka is a one-way road; request-reply can be done but usually shouldn't be.

You need separate request and reply topics, `message_id` and `original_message_id` to match them, and somewhere to keep replies. If you must do it, package the client side as a shared library.

::::deep[A full request-reply design]
- It needs a reply topic, an ID to match pairs and somewhere to wait for the result.
- A local pool for replies (a Guava cache with TTL) with polling or a `CompletableFuture` callback.
- Multiple instances: a group per instance is wasteful, a shared group delivers replies to the wrong instance.
- Ways out: a shared reply store (Redis), sending replies to a fixed partition, or a "return address" (attach the requestor's address so the replier calls back over HTTP).
::::

## Exercises

### Exercise 1: Review a money-transfer service

The `transfer` service does: `@Transactional` { debit account A; credit account B; `kafkaTemplate.send("transfer-events", event)` }. The `notification` consumer receives the event and sends a push notification, with auto-commit on. Point out every place things can diverge, duplicate or get lost, and propose a fixed design.

::::deep[Solution to Exercise 1]
**Problems:**

1. **Dual write**: the event is sent inside the DB transaction. If the DB commit fails, the event is already out (a notification for a transfer that didn't happen). If the send fails, it depends on the code: the transfer may roll back because of a Kafka error, or the error is swallowed and the event lost (`send()` is async, so a `try/catch` doesn't catch broker errors).
2. **No key**: one account's events scatter across partitions, losing order.
3. **Consumer**: auto-commit with synchronous processing is at-least-once, so pushes can be duplicated; there's no dedupe.

**Fix:**

- Write an `outbox` row (key = `transfer_id` or `account_id`) in the same transaction as the two balance updates; Debezium emits it to `transfer-events`.
- Debezium's producer: `acks=all`, idempotence on.
- Consumer: disable auto-commit, commit after the push is sent; dedupe on `event_id` with a `processed_message` table (unique) or a Redis `SET NX` with TTL, since the push isn't part of a DB transaction. Accept a small chance of a duplicate push if Redis loses the key: a push is a side effect that tolerates duplicates.
::::

### Exercise 2: Exactly-once for a reward-points pipeline

Pipeline: `orders` → service A computes points per order and writes `points-delta` → service B reads `points-delta` and updates a `user_points` table in PostgreSQL. Design it so each order adds points exactly once.

::::deep[Solution to Exercise 2]
- **A (Kafka → Kafka)**: a Kafka transaction. A stable `transactional.id` per instance; write `points-delta` and `sendOffsetsToTransaction` for `orders` in the same transaction. Key = `user_id`. Or write A in Kafka Streams with `exactly_once_v2`.
- **B (Kafka → DB)**: read with `read_committed`. In **one** PostgreSQL transaction: `INSERT INTO points_applied(order_id) ...` (unique `order_id`); if it's a duplicate, skip; otherwise `UPDATE user_points SET points = points + :delta WHERE user_id = :u`. Commit the DB, then commit the offset.
- **A stronger variant for B**: store the Kafka offsets in PostgreSQL itself, in the same transaction (a `consumer_offsets(topic, partition, offset)` table), and `seek()` to them on startup. The DB becomes the single source of truth, with no per-order dedupe table needed; still keep the unique `order_id` to guard against A re-emitting.
::::

## Remember

- [ ] Neither "emit first" nor "wrap in a DB transaction" fixes a dual write.
- [ ] DB + Kafka: outbox in the same transaction, Debezium reads the WAL; costs latency, table growth, at-least-once.
- [ ] Aggregation flow: Kafka transaction + `read_committed`.
- [ ] Sink flow: at-least-once + an idempotent consumer.
- [ ] Lose nothing: `acks=all`, idempotence, commit after processing; auto-commit is dangerous with async processing.
- [ ] End-to-end order: same key, idempotent producer, sequential per partition.

## Useful phrases for interviews

- "Saving to the database and then publishing is a dual write."
- "There's no transaction that spans both a database and a message broker."
- "We write the event to an outbox table in the same transaction."
- "Debezium does change data capture from the PostgreSQL WAL."
- "Exactly-once in Kafka doesn't cover side effects like emails or DB writes."
- "For the sink flow, exactly-once means at-least-once delivery plus an idempotent consumer."
- "The transactional ID lets the broker fence zombie producers."
- "We only need a partial order per account, not a global one."
- "Don't order events across machines by wall-clock time."
- "We deduplicate with a unique constraint on the request ID."
