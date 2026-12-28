---
title: "How do Kafka and RabbitMQ differ fundamentally, and what criteria do you use to choose a message broker?"
level: mid
access: pro
order: 140
subtopic: messaging-basics
tags: [kafka, rabbitmq, broker-selection]
posts: [message-broker-va-cach-chon, giao-tiep-realtime-va-message-broker, kafka-vs-rabbitmq-khi-nao-chon, rabbitmq-exchange-queue-routing]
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
  wrong:
    - "True, an exchange can route to a new queue, but it only gets messages sent after binding. The past 7 days were deleted on ack."
    - "Push speed is beside the point. Old RabbitMQ messages were deleted on ack, so nothing is left to reread."
    - "Kafka is the right pick, but the reason is backwards: Kafka does not delete on read, which is why replay works."
---

## Short answer

Kafka is a distributed log: it keeps messages for the retention period, and each group tracks its own offsets, so it can read them again. RabbitMQ is a queue: the broker routes through exchanges, pushes messages to consumers and deletes them once acked.

```mermaid
flowchart TB
  subgraph R["RabbitMQ: deleted after ack"]
    RP["Producer"] -->|"key order.created"| RX["Exchange orders"]
    RX -->|"binding order.*"| RQ["Queue billing"]
    RQ -->|"push"| RC["Consumer"]
    RC -.->|"ack: message deleted"| RQ
  end
  subgraph K["Kafka: kept for retention"]
    KP["Producer"] -->|"append"| KL["orders P0: offsets 0..41"]
    KL -->|"pull, offset 41"| KB["Group billing"]
    KL -->|"replay from 0"| KA["New group analytics"]
  end
  RC ~~~ KP
```

**3 points to say:**

1. Kafka replays; RabbitMQ deletes after ack.
2. Choose by semantics first.
3. You can run both.

## 1. Rereading old events in Kafka and RabbitMQ

Say a new analytics service starts today and needs last week's events. On Kafka, it uses a new group and reads from the oldest offset still kept. Retention of 7 days or more covers it, and `billing` carries on from its own position.

On RabbitMQ you create a queue and bind it to the exchange, and it only receives messages that arrive after the binding. Last week's events were deleted when `billing` acked them. To read them again you would need RabbitMQ Streams, which store data differently from ordinary queues.

## 2. Routing messages with RabbitMQ exchanges

RabbitMQ is neater than Kafka at sending each kind of order to a different place. `direct`, `topic` and `fanout` exchanges pick queues by routing key, so refunds and new orders take separate paths and consumers don't filter anything. It also has priorities and per-message acks, which suit task queues.

Kafka only splits by topic and key. A consumer that wants a small part of a topic still pulls everything and throws the rest away.

## 3. Criteria for choosing a message broker

1. How messages are used: Kafka for replay and independent groups, RabbitMQ for routing and sharing out work.
2. Durability, ordering, scale.
3. Whether the team can operate it.

A system with both needs can run both, as long as you accept the operating cost.

## Follow-up questions

- **Where do SQS and Pulsar fit?** SQS needs no operations, but only FIFO queues keep order. Pulsar separates storage from serving.
- **How do you defend the choice?** Include the cost of switching brokers later; "Kafka is faster" isn't enough.
- **Trap:** Ruling out RabbitMQ because "it loses messages". Quorum queues with publisher confirms are durable, so that argument falls apart at once.
