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

Kafka is a distributed log: messages are written durably, kept per retention, consumers manage their own offsets and can re-read. RabbitMQ is a smart message queue: the broker routes through exchanges, pushes messages to consumers and deletes them after ack. Kafka wins on throughput, replay, many independent consumers and stream processing; RabbitMQ wins on flexible routing, priorities, delays, per-message ack and low latency at moderate volume.

## Deep dive

| Criterion | Kafka | RabbitMQ |
|---|---|---|
| Model | Log, pull, consumer keeps offset | Queue, push, broker keeps state |
| After reading | Still there, replayable | Deleted after ack |
| Ordering | Per partition | Per queue (single consumer) |
| Scale | Partitions over many brokers, millions msg/s | Quorum queues, typically tens of thousands msg/s per queue |
| Routing | By topic/key | Direct/topic/fanout/headers exchanges |
| Retry/DLQ | DIY (retry topics) | Built-in dead-letter exchange, TTL |

### Deciding, in order

1. Semantics you need: replay, event sourcing, many teams reading the same stream? Kafka. A task queue with routing, priority, per-message ack/requeue? RabbitMQ.
2. Durability and ordering requirements.
3. Throughput and retention scale.
4. Your team's ops capacity and available managed services (MSK, Confluent Cloud, Amazon MQ, SQS/SNS).
5. Ecosystem: Kafka Connect, Streams, Debezium.

For an order-processing system: Kafka fits as the event backbone (`OrderPlaced` for many services, audit, replay), while per-task commands (send an email, render a PDF) can use RabbitMQ or SQS. At low volume with one team, a DB job table with `SKIP LOCKED` may be enough.

## Tips & follow-ups

- Do not answer "Kafka is faster"; explain the model difference and tie it to requirements.
- Follow-up: where do Redis Streams, Pulsar and SQS fit? Pulsar separates compute and storage; SQS needs no ops but ordering only exists in FIFO queues.
- Senior point: mention the cost of switching brokers later (clients, semantics, monitoring) to justify the choice.
- **Common misconception:** RabbitMQ is not durable. Quorum queues with publisher confirms are durable; the difference is the model, not reliability.
