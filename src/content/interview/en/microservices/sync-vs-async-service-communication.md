---
title: "When should services call each other synchronously, and when asynchronously via messages?"
level: mid
access: free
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
---

## Short answer

Go **synchronous** (REST/gRPC) when the caller **needs the result now** and the operation is short; go **asynchronous** (Kafka, RabbitMQ, webhooks) when the work **can happen later**, takes long, or **many parties need to know**. Async removes **temporal coupling**, at the cost of **eventual consistency** and handling duplicates and reordering.

```mermaid
flowchart TD
  Q["Caller needs result now?"] -->|"yes, short operation"| S["Sync: REST, gRPC"]
  Q -->|"can happen later"| A["Async: Kafka, RabbitMQ"]
  Q -->|"many parties need it"| A
  Q -->|"long, third-party work"| W["Queue + webhook, processing"]
```

**3 points to say:**

1. **Sync** when you need the result now; **async** when it can wait, takes long, or **many parties need** the same event.
2. A sync chain **multiplies availability** (4 services at 99.9% → ~99.6%); async trades that for **eventual consistency** and must handle duplicates and reordering.
3. A screen needing many sources → a **read model**; long work → **queue + webhook** and a "processing" status.

## 1. How do they compare?

| | Synchronous | Asynchronous |
|---|---|---|
| Coupling | Both sides must be up | Only the broker must be up |
| Latency | Adds up along the call chain | Fast reply, processed later |
| Failures | Propagate back to the caller | Retries in the consumer, DLQ |
| Consistency | Result readable immediately | Eventual, needs idempotency |
| Debugging | Easy to follow one request | Needs tracing across messages |

A synchronous chain's availability is **a product**: 4 services at 99.9% → ~**99.6%**.

## 2. A screen needs data from 4 services?

- Build a **read model (CQRS)**: one service listens to the 4 services' events and stores a **pre-joined** table for the screen, served in one query.
- The cost: data lags a few seconds, and duplicates/reordering must be handled with **versions**.
- Parts that must be live (stock, price) get **a separate synchronous call** with a timeout and fallback.

## 3. A long third-party task (eKYC, 5–60 seconds)?

- **Don't hold** the user's request for 60 seconds: it ties up a thread and the load balancer cuts it.
- Create the request via **a queue + worker** with an idempotency key, get the result via **webhook**.
- A job queries the status of stuck requests.
- The frontend shows "verifying" and **polls/uses SSE** against your own backend.

## 4. Command vs event?

A **command** is "do X" sent to one party; an **event** is "X happened" for whoever cares. Details and the "disguised command" trap are in [Queues vs pub/sub, events vs commands](/en/interview/messaging-kafka/queue-vs-pubsub-push-pull/).

## Follow-up questions

- **Write the DB then publish, and crash in between?** **Transactional outbox**.
- **Does async remove schema coupling?** No: you need a schema registry or event versioning.
- **How does a queue differ from event streaming?** A queue (RabbitMQ, SQS): each message is handled by **one consumer**, then deleted. Event streaming (Kafka): one event is read independently by **many consumer groups** and kept for replay.
- **Trap:** "Switching to messaging removes failures." They just move to the consumer: retries, DLQs and poison messages still need design.

::::deep[Poison messages]
A message that always makes the consumer fail (corrupt data, unknown schema) gets retried forever and **blocks the whole partition** behind it under sequential processing. Cap the retries, then move it to a **DLQ** with the failure reason, alert, and have tooling to inspect, fix and replay from the DLQ. Separate transient errors (slow DB: retry with backoff) from permanent ones (parse error: straight to the DLQ).
::::

::::deep[Placing an order: which steps are sync, which are async]
| Step | How | Why |
|---|---|---|
| Check the user, check stock | Synchronous (REST/gRPC) with a timeout | You need the answer before creating the order |
| Charge the payment | Synchronous, or a saga if the payment gateway is slow | The user is waiting for "paid" |
| Send email, create the shipment, add points, analytics | An `OrderPlaced` event via the outbox | Can happen later; a new consumer needs no change in Order |

Queues and brokers deliver **at least once**, not "exactly once": consumers still have to be idempotent.
::::
