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

**Kafka** is a **distributed log**: it keeps messages for the retention period and consumers track their own offsets, so they **can re-read**. **RabbitMQ** is a **smart queue**: the broker routes via exchanges, **pushes** to consumers and **deletes after ack**.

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

## 1. How do the models differ?

Easy to remember: RabbitMQ is a **mailbox** (take a letter out and it's gone), Kafka is a **ledger** (written forever, anyone can re-read).

| | Kafka | RabbitMQ |
|---|---|---|
| Storage | log, kept by retention | queue, deleted after ack |
| Delivery | consumers pull | broker pushes |
| Replay | yes, by offset | no (except RabbitMQ Streams) |
| Routing | by topic, key | exchanges: direct, topic, fanout |

## 2. In what order do you decide?

1. **Semantics**: replay and independent groups? Or routing, priorities, task queues?
2. Durability, ordering, scale.
3. Finally, whether the team can operate it.

A new service rebuilding its data from the last 7 days of events: Kafka does it out of the box, while a new RabbitMQ queue only gets messages arriving after it's bound.

## Follow-up questions

- **Where do SQS and Pulsar fit?** SQS needs no operations but orders only in FIFO queues; Pulsar separates storage from serving.
- **How do you justify the choice?** Mention the cost of switching later; don't just say "Kafka is faster".
- **Trap:** "RabbitMQ isn't durable." Quorum queues with publisher confirms are durable; the difference is the model, not reliability.
