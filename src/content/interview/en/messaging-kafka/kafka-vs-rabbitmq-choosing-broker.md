---
title: "How do Kafka and RabbitMQ differ fundamentally, and what criteria do you use to choose a message broker?"
level: mid
access: free
order: 80
tags: [kafka, rabbitmq, broker-selection]
posts: [message-broker-va-cach-chon, giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull, kafka-topic-partition-offset]
---

## Short answer

**Kafka** is a **distributed log**: messages are stored durably and kept by retention, and **consumers manage their own offsets and can re-read**. **RabbitMQ** is a **smart message queue**: the broker routes via exchanges, **pushes** messages to consumers and **deletes them after ack**. Kafka wins on throughput, replay, many independent consumers and stream processing; RabbitMQ wins on flexible routing, priorities, delays, per-message acks and low latency at moderate volume.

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

## Summary

- Kafka: durable log, pull, replay, high throughput.
- RabbitMQ: queue, push, flexible routing, deleted after ack.
- Decide by semantics first, then durability/ordering, scale, operations.
- You can use both for two kinds of work.

## Follow-up questions

- **Where do Redis Streams, Pulsar and SQS fit?** Pulsar separates compute and storage; SQS needs no operations but orders only in FIFO queues.
- **How do you justify the choice?** Mention the cost of switching brokers later (clients, semantics, monitoring); don't just say "Kafka is faster".
- **Trap:** "RabbitMQ isn't durable." Quorum queues with publisher confirms are durable; the difference is the model, not reliability.
