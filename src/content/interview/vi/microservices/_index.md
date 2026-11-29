---
title: "Microservices"
description: "Ranh giới service, saga, outbox, idempotency, timeout, retry, circuit breaker, tích hợp thanh toán và tracing."
order: 150
subtopics:
  - id: boundaries
    title: "Tách service"
    description: "Khi nào tách, nguyên tắc thiết kế, database riêng và tách dần monolith."
  - id: communication
    title: "Giao tiếp giữa service"
    description: "Sync hay async, event-driven, CQRS, discovery, gateway, config và auth."
  - id: resilience
    title: "Chịu lỗi"
    description: "Timeout, retry, circuit breaker, bulkhead và idempotency."
  - id: distributed-transactions
    title: "Transaction phân tán"
    description: "2PC, saga và TCC."
  - id: distributed-jobs
    title: "Job chạy trên nhiều instance"
    description: "ShedLock, Quartz, lease và fencing token."
  - id: tracing
    title: "Distributed tracing"
    description: "Trace, span, truyền context và sampling với OpenTelemetry."
  - id: integrations
    title: "Tích hợp bên thứ ba và thanh toán"
    description: "Adapter, webhook, IPN và đối soát thanh toán."
---
