---
title: "Messaging & Kafka"
description: "Message broker, kiến trúc Kafka, producer và consumer group, rebalance, thứ tự, exactly-once và outbox."
order: 140
concise: true
subtopics:
  - id: messaging-basics
    title: "Message broker cơ bản"
    description: "Vì sao cần broker, queue và pub/sub, delivery semantics, Kafka hay RabbitMQ."
  - id: kafka-core
    title: "Topic, partition và consumer group"
    description: "Offset, key và partition, consumer group, vì sao Kafka nhanh, số partition."
  - id: producer
    title: "Producer không mất tin"
    description: "send() bên trong, acks và idempotent producer, ISR và high watermark."
  - id: consumer
    title: "Consumer, offset và rebalance"
    description: "Commit offset, max.poll, thứ tự, consumer lag và rebalance."
  - id: reliable-processing
    title: "Xử lý tin an toàn"
    description: "Retry và DLQ, outbox, consumer idempotent và exactly-once."
---
