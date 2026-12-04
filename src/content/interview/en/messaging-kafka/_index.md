---
title: "Messaging & Kafka"
description: "Message brokers, Kafka architecture, producers and consumer groups, rebalancing, ordering, exactly-once and the outbox."
order: 140
concise: true
subtopics:
  - id: messaging-basics
    title: "Message broker basics"
    description: "Why a broker, queues vs pub/sub, delivery semantics, Kafka or RabbitMQ."
  - id: kafka-core
    title: "Topics, partitions and consumer groups"
    description: "Offsets, keys and partitions, consumer groups, speed, partition count."
  - id: producer
    title: "Producers that don't lose messages"
    description: "Inside send(), acks and idempotent producers, ISR and the high watermark."
  - id: consumer
    title: "Consumers, offsets and rebalances"
    description: "Offset commits, max.poll, ordering, consumer lag and rebalancing."
  - id: reliable-processing
    title: "Processing messages safely"
    description: "Retries and DLQs, the outbox, idempotent consumers and exactly-once."
---
