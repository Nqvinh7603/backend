---
title: "How do Kafka and RabbitMQ differ fundamentally, and what criteria do you use to choose a message broker?"
level: mid
access: free
order: 140
subtopic: messaging-basics
tags: [kafka, rabbitmq, broker-selection]
posts: [message-broker-va-cach-chon, giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull, kafka-topic-partition-offset]
quiz:
  question: "A new service must reread every event from the last 7 days to rebuild its data. Which broker fits and why?"
  options:
    - "Kafka, since it keeps messages by retention and allows rereading old offsets"
    - "RabbitMQ, since exchanges can route to a newly created queue"
    - "RabbitMQ, since the broker pushes messages to consumers faster"
    - "Kafka, since it deletes messages right after the consumer acks"
  answer: 0
  why: "Kafka is a distributed log: reading does not delete, so a new consumer can rewind. RabbitMQ deletes messages after ack, and a new queue only gets messages that arrive after it is bound."
---

## Short answer

**Kafka** is a **distributed log**: it keeps messages by retention, consumers manage their own offsets and **can re-read**. **RabbitMQ** is a **smart message queue**: the broker routes through exchanges, **pushes** to consumers and **deletes after ack**.

```mermaid
flowchart TD
  Q{"Need replay or streaming?"} -->|"Yes"| K["Kafka"]
  Q -->|"No"| R{"Routing, priority, delay?"}
  R -->|"Yes"| M["RabbitMQ"]
  R -->|"No"| V{"Very high throughput?"}
  V -->|"Yes"| K
  V -->|"No"| E["Whatever the team operates"]
```

**3 points to say:**

1. Kafka: **durable log, pull, replay, high throughput**; RabbitMQ: **queue, push, flexible routing, deleted after ack**.
2. Choose by **semantics first** (replay or routing), then durability/ordering, scale, and finally **operations**.
3. You can **use both** for two kinds of work; easy to remember: RabbitMQ is a **mailbox**, Kafka is a **ledger**.

## 1. How do the models differ?

| Aspect | Kafka | RabbitMQ |
|---|---|---|
| Model | Log, pull, consumers hold offsets | Queue, push, broker holds state |
| After reading | Still there, replayable | Deleted after ack |
| Ordering | Per partition | Per queue (single consumer) |
| Scale | Partitions across brokers, millions of msg/s | Quorum queues, typically tens of thousands of msg/s per queue |
| Routing | By topic/key | Exchanges: direct/topic/fanout/headers |
| Retry/DLQ | Build it yourself (retry topics) | Built-in dead-letter exchanges, TTL |

## 2. In what order do you decide?

1. **Semantics**: replay, event sourcing, several teams reading one stream → Kafka. A task queue with routing, priorities, per-message ack/requeue → RabbitMQ.
2. **Durability and ordering**.
3. **Scale**: throughput and retention.
4. **Operational capacity** and available managed services (MSK, Confluent Cloud, Amazon MQ, SQS/SNS).
5. **Ecosystem**: Kafka Connect, Streams, Debezium.

## 3. An order-processing example?

- **Kafka** as the event backbone: `OrderPlaced` for many services, audit, replay.
- **RabbitMQ or SQS** for one-off command tasks: sending emails, generating PDFs.
- **Low volume, one team**: a DB job table with `SKIP LOCKED` may be enough.

## Follow-up questions

- **Where do Redis Streams, Pulsar and SQS fit?** Pulsar separates compute and storage; SQS needs no operations but orders only in FIFO queues.
- **How do you justify the choice?** Mention the cost of switching brokers later (clients, semantics, monitoring); don't just say "Kafka is faster".
- **Trap:** "RabbitMQ isn't durable." Quorum queues with publisher confirms are durable; the difference is the model, not reliability.

::::deep[Core concepts on each side, and what changed in recent versions]
**RabbitMQ** (AMQP): producers send to an **exchange**, which uses the **routing key** and **bindings** to push into **queues**; a consumer sends an **ack** when done and only then does the broker delete the message. If the consumer dies before acking, the message is redelivered; messages rejected too often go to a **dead-letter exchange**. There are four exchange types: direct, topic, fanout, headers.

**Kafka**: a **topic** is split into **partitions**, each an append-only log with **offsets**. Within a **consumer group**, each partition goes to one consumer; each group keeps its own offsets, so the same event serves several services. Messages are deleted when **retention** expires, whether read or not.

Changes worth mentioning in an interview:

- **Kafka 4.0** (2025) removed ZooKeeper entirely; clusters run in **KRaft** mode (metadata managed by Raft inside Kafka).
- **RabbitMQ 4.0** removed classic mirrored queues; for replication use **quorum queues**. RabbitMQ has also had **Streams** (retained, re-readable logs) since 3.9, so "only Kafka can replay" is no longer absolute.
::::
