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

Call synchronously (REST, gRPC) when the caller needs the result now. Send a message (Kafka, RabbitMQ) when work can happen later, takes long, or many parties need to know; the price is data that arrives late.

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

## 1. Choosing sync or async when placing an order

For an order, the stock check has to finish right away, because the customer must hear if the item is gone. A confirmation email ten seconds later bothers nobody. The first is a synchronous call, the second an event.

Don't make everything synchronous. Four services in series, each up 99.9% of the time, leave the flow at 0.999⁴ ≈ 99.6%, and their latencies add up. With messages, a receiver can be down for a while and the event waits in the broker. The cost is that customers may see old data briefly, and consumers must be idempotent because a message can arrive twice.

## 2. Combining data from several services with a read model

Calling four services on every screen load lowers availability the same way. Build a read model: one service listens to events from all four, stores a pre-joined table and answers with one query. Price and stock need the latest value, so fetch those synchronously with a timeout and a fallback.

## 3. Handling long jobs with a queue and webhook

An eKYC check takes 5 to 60 seconds. Holding the user's request that long ties up a thread, and load balancers often cut it. Save the request, put it on a queue and reply at once. A worker calls the eKYC provider and the result comes back by webhook. The screen shows "verifying" and polls your backend.

## Follow-up questions

- **The DB write succeeds, then a crash before publishing?** Use a transactional outbox: write the event in the same transaction and let another process send it.
- **Do events remove schema coupling?** No. Changing a field still breaks consumers, so you need versions and a schema registry.
- **Trap:** Moving to messages doesn't make failures disappear. They move to the consumer, and without retries and a DLQ nobody knows which orders were dropped.
