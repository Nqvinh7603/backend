---
title: "When should services call each other synchronously, and when asynchronously via messages?"
level: mid
access: pro
order: 210
subtopic: communication
tags: [microservices, messaging, cqrs]
posts: [microservices-ranh-gioi-service, tich-hop-api-ben-thu-ba]
related: [kafka-dual-write-outbox, circuit-breaker-bulkhead-cascading-failure, webhook-handler-security-ordering, queue-vs-pubsub-push-pull]
quiz:
  question: "The order flow calls 4 services synchronously in sequence, each at 99.9% availability. Roughly what is the flow's availability?"
  options:
    - "99.9%, because the flow is only as weak as its weakest service"
    - "99.99%, because the four services back each other up"
    - "About 96%, because each service subtracts 1%"
    - "About 99.6%, because availability in series multiplies"
  answer: 3
  why: "A synchronous chain works only when every service is up: 0.999⁴ ≈ 99.6%, lower than any single one. That is why work that can wait should go async."
  wrong:
    - "The flow fails when any one service fails, so failure odds add up. The result is lower than the weakest service."
    - "Backing each other up needs replicas in parallel. In series all four must be up at once."
    - "Each service loses 0.1%, not 1%. Four of them lose about 0.4%, leaving 99.6%."
---

## Short answer

**Synchronous** (REST, gRPC) when the caller **needs the result now**. **Asynchronous** (Kafka, RabbitMQ) when work **can happen later**, takes long, or **many parties need to know**. In exchange, data **updates later** and you must guard against duplicates.

```mermaid
flowchart TD
  Q["Caller needs the result now?"] -->|"yes, short operation"| S["Sync: REST, gRPC"]
  Q -->|"can happen later"| A["Async: Kafka, RabbitMQ"]
  Q -->|"many parties need to know"| A
  Q -->|"long job, third party"| W["Queue + webhook, processing"]
```

**3 points to say:**

1. Sync chains multiply availability.
2. Async trades for lagging data.
3. Long jobs: queue, webhook, "processing".

## 1. How do they compare?

A phone call means waiting for the other person to pick up; a text lets you send and move on while they read it later.

| | Sync | Async |
|---|---|---|
| Dependency | both sides must be up | only the broker must be up |
| Latency | adds up along the chain | quick reply, processed later |
| Consistency | result visible now | arrives later, needs idempotency |

A sync chain's availability is the **product**: 4 services at 99.9% in series give 0.999⁴ ≈ **99.6%**.

## 2. A screen needs data from 4 services?

- Build a **read model**: one service listens to all 4 services' events, stores a pre-joined table, answers in one query.
- Parts that must be live (stock, price) get a separate sync call with timeout and fallback.

## 3. A long third-party job (eKYC 5–60 s)?

- Don't hold the user's request for 60 seconds: it ties up threads and load balancers cut it.
- Send the request via **queue + worker**, receive the result via **webhook**.
- The screen shows "verifying" and polls your backend.

## Follow-up questions

- **Write DB then publish, crash in between?** Use a **transactional outbox**.
- **Does async remove schema coupling?** No: events still need versions and a schema registry.
- **Trap:** "Moving to messages removes failures." Failures just move to the consumer: retries, DLQ and bad messages still need design.
