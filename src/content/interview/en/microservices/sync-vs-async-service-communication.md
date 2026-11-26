---
title: "When should services call each other synchronously, and when asynchronously via messages?"
level: mid
access: free
order: 30
tags: [microservices, messaging, cqrs]
posts: [microservices-ranh-gioi-service, tich-hop-api-ben-thu-ba]
related: [kafka-dual-write-outbox, circuit-breaker-bulkhead-cascading-failure, webhook-handler-security-ordering]
---

## Short answer

Use synchronous calls (REST/gRPC) when the caller needs the result right now to answer the user and the operation is short. Use asynchronous messaging (Kafka, RabbitMQ, webhooks) when work can happen later, takes long, or many parties care about the same event. Async removes temporal coupling: if the receiver is down, the message waits. The price is eventual consistency and handling duplicates and reordering.

## Deep dive

| | Synchronous | Asynchronous |
|---|---|---|
| Coupling | Both sides must be up | Only the broker must be up |
| Latency | Adds up along the chain | Fast reply, processed later |
| Failures | Propagate back to the caller | Retried in the consumer, DLQ |
| Consistency | Result readable immediately | Eventual, needs idempotency |
| Debugging | Easy to follow one request | Needs tracing across messages |

Availability of a sync chain multiplies: 4 services at 99.9% each give about 99.6%.

### A screen that needs data from 4 services

Instead of calling 4 services synchronously per request, build a **read model (CQRS)**: one service consumes events from the 4 services, stores a pre-joined table for that screen, and serves it in one query. The cost is a few seconds of lag and guarding against duplicate/out-of-order events with versions. For the part that must be live (stock, price), make a separate sync call with a timeout and a fallback.

### Long-running third-party work

Say eKYC returns a result after 5–60 seconds: don't hold the user request for 60 seconds (it pins a thread and times out at the load balancer). Create the request via a queue + worker with an idempotency key, receive the result by webhook, run a job that polls stuck requests, and let the frontend show "verifying" while polling/SSE against your own backend.

## Tips & follow-ups

- Follow-up: "You write to the DB and then publish an event; what if you crash in between?" → transactional outbox.
- Distinguish commands (sent to one party, expecting an outcome) from events (facts that happened; whoever cares subscribes).
- Senior angle: async does not remove schema coupling; you still need a schema registry or event versioning.
- **Common misconception:** switching to messages makes failures go away. They just move to the consumer: retries, DLQ and poison messages still need design.
