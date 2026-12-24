---
title: "What is event-driven architecture, and what do you gain and lose versus calling APIs directly?"
level: mid
access: pro
order: 250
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

In **event-driven architecture**, a service **publishes events** about what happened (`OrderPlaced`), and whoever cares listens; **the producer doesn't know its consumers**. You gain **loose coupling**; you lose **immediate consistency**, and events may be **duplicated or out of order**.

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

## 1. How is it different from calling an API?

Like a neighbourhood loudspeaker: the announcer doesn't need to know who listens. Calling an API is like phoning each house.

| | API calls (REST, gRPC) | Event-driven |
|---|---|---|
| Producer knows receivers | yes | no |
| One receiver is down | the whole flow fails | the event waits in the broker |
| New receiver | change the producer | add a consumer |
| Result | immediate | arrives ms to seconds later |

Adding reward points: the rewards service listens to `OrderPlaced`, and the order service changes nothing.

## 2. What is the price?

- **Eventual consistency**: right after ordering, points may not show yet.
- **At-least-once**: an event may arrive twice, so consumers must be **idempotent**.
- **Ordering** is only guaranteed within a partition: key by `orderId`.
- DB write and publish can diverge: use a **transactional outbox**.
- Harder debugging: put a `traceId` in message headers.

## 3. When should you not use it?

- A small system with one team: the broker is one more thing to run.
- Steps that need immediate consistency (debiting a balance) or where the user must wait for the result.

## Follow-up questions

- **Is event sourcing EDA?** No: event sourcing is how you **store state**; EDA is how services **communicate**.
- **How should events be named?** Past tense (`OrderPlaced`), not commands sent to one service (`GiveRewardPoints`).
- **Trap:** "Event-driven means no coupling." Coupling moves into the **event schema**; renaming a field still breaks consumers.
