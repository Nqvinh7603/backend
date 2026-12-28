---
title: "What is event-driven architecture, and what do you gain and lose versus calling APIs directly?"
level: mid
access: pro
order: 270
subtopic: communication
tags: [event-driven, kafka, eventual-consistency]
posts: [message-broker-va-cach-chon, microservices-ranh-gioi-service]
related: [sync-vs-async-service-communication, kafka-dual-write-outbox, idempotent-kafka-consumer]
quiz:
  question: "You need to award reward points on every new order. In an event-driven architecture, what must the order service change?"
  options:
    - "Add a call to the rewards service right after saving the order"
    - "Nothing: the rewards service listens to the `OrderPlaced` event itself"
    - "Publish an extra `GiveRewardPoints` event addressed to the rewards service"
    - "Wait for the rewards service to confirm before committing the order"
  answer: 1
  why: "The producer publishes what happened and does not know its consumers, so a new feature is just a new consumer. A command-style event addressed to one service brings the coupling back."
  wrong:
    - "That is a direct API call: the order service must know the rewards service and change for every new feature."
    - "An event states what happened; it gives no orders. Addressing one service means the producer knows its consumer again."
    - "Waiting for confirmation is a synchronous call: if rewards is down, orders fail. Event-driven exists to avoid that."
---

## Short answer

A service publishes events about what happened (`OrderPlaced`), whoever cares listens, and the publisher doesn't need to know who they are. New features barely touch old code, but data catches up later, and events can repeat or arrive out of order.

```mermaid
flowchart TD
  O["Order service"] -->|"OrderPlaced via outbox"| K["Kafka topic order-events"]
  K --> P["Payment"]
  K --> N["Notification"]
  K -->|"added later, Order unchanged"| L["Loyalty"]
```

**3 points to say:**

1. A new feature = a new consumer.
2. Events may repeat or arrive late.
3. You need an outbox and idempotent consumers.

## 1. Adding a consumer without changing the order service

With API calls, `placeOrder()` saves the order, calls payment, then calls notification. To award points, the order team has to add a third call, and when the rewards service is down, orders can easily fail too.

With events, `placeOrder()` saves the order and publishes `OrderPlaced`. The rewards service subscribes on its own and the order team changes nothing. If rewards goes down for a while, the events wait in Kafka.

## 2. Delayed data, duplicate and out-of-order events

Events arrive milliseconds to seconds later, so points can show up after the order. The screen has to cope with that gap. A few more things are now yours to handle:

- An event can arrive twice, so consumers must be idempotent, or the customer gets double points.
- Order is only kept within a partition, so use `orderId` as the key.
- If the app dies after saving the order but before publishing, the event is lost. A transactional outbox writes both in one transaction.
- Failures are spread over several services, so put a `traceId` in the message headers to follow them.

## 3. When to call an API directly

When a step needs its result right away, such as debiting a balance, or a user is waiting for the answer, an API call is simpler. A small system run by one team doesn't justify a broker yet either.

## Follow-up questions

- **Is event sourcing the same as event-driven?** No. Event sourcing is a way to store state; event-driven is how services talk.
- **How do you name events?** In the past tense, like `OrderPlaced`. `GiveRewardPoints` is an order to one service, and the publisher has to know its receiver again.
- **Trap:** Believe events remove all coupling, rename a field in `OrderPlaced`, and every consumer reading it breaks.
