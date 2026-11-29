---
title: "Microservices"
description: "Service boundaries, sagas, the outbox, idempotency, timeouts, retries, circuit breakers, payment integration and tracing."
order: 150
subtopics:
  - id: boundaries
    title: "Drawing service boundaries"
    description: "When to split, design principles, database per service, strangler fig."
  - id: communication
    title: "Service communication"
    description: "Sync or async, event-driven, CQRS, discovery, gateway, config and auth."
  - id: resilience
    title: "Resilience"
    description: "Timeouts, retries, circuit breakers, bulkheads and idempotency."
  - id: distributed-transactions
    title: "Distributed transactions"
    description: "2PC, sagas and TCC."
  - id: distributed-jobs
    title: "Jobs across many instances"
    description: "ShedLock, Quartz, leases and fencing tokens."
  - id: tracing
    title: "Distributed tracing"
    description: "Traces, spans, context propagation and OpenTelemetry sampling."
  - id: integrations
    title: "Third-party and payment integrations"
    description: "Adapters, webhooks, IPN and payment reconciliation."
---
