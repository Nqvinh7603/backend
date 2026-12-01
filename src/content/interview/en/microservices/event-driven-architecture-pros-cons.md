---
title: "What is event-driven architecture, and what do you gain and lose versus calling APIs directly?"
level: mid
access: free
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
---

## Short answer

In an **event-driven architecture**, a service **publishes events** about what happened (`OrderPlaced`) to a broker and whoever cares listens; **the producer doesn't know its consumers**. You gain **loose coupling** and easy new features; you lose **immediate consistency**, get **duplicate or out-of-order** events, and tracing gets harder.

```mermaid
flowchart TD
  O["Order service"] -->|"OrderPlaced via outbox"| K["Kafka topic order-events"]
  K --> P["Payment"]
  K --> N["Notification"]
  K -->|"added later, Order unchanged"| L["Loyalty"]
```

**3 points to say:**

1. The producer **publishes what happened** (past tense) and **doesn't know consumers**: loose coupling, a new feature is just a new consumer.
2. The cost: **eventual consistency**, **duplicate** events (at-least-once), **out-of-order** across partitions, harder debugging.
3. Must-haves: **transactional outbox**, **idempotent** consumers, **key per entity**, `traceId` in headers.

## 1. How does it differ from calling APIs directly?

| | Request-driven (REST/gRPC) | Event-driven |
|---|---|---|
| Producer knows the receivers | Yes, calls each service | No, just publishes |
| One receiver is down | The whole flow fails | The event waits in the broker |
| Adding a receiver | Change the producer | Add a consumer, producer untouched |
| Result | Immediate | Later, milliseconds to seconds |

## 2. How much data does an event carry?

- **Event notification**: just `orderId`; consumers call back for details. Light, but the producer gets called synchronously again.
- **Event-carried state transfer**: carries everything consumers need; consumers are more autonomous, events are heavier and the schema must be managed.
- Events are named **in the past tense**, are **immutable**, and are **versioned**.

## 3. What price do you pay?

- **Eventual consistency**: the screen right after ordering may not show the loyalty points yet.
- **At-least-once**: an event may arrive twice → consumers must be **idempotent**.
- **Ordering**: guaranteed only within a partition → choose the right key (`orderId`).
- **DB write and publish can diverge** → **transactional outbox**.
- **Debugging**: you need a `traceId` in the message headers.
- **Schema**: field changes must be backward compatible, usually via a schema registry.

## 4. When shouldn't you use it?

- A small system, one team: the broker is one more thing to operate.
- Steps that need **immediate consistency** (debiting a balance) or where the user **must wait for the result**.
- A team without observability for asynchronous flows.

## Follow-up questions

- **Is event sourcing the same as EDA?** No: event sourcing stores **state** as a sequence of events; EDA is how services **communicate**. Each can be used without the other.
- **Choreography or orchestration?** For a few steps, choreography (each service listens on its own); for long processes with many compensating branches, an orchestrator is easier to follow.
- **Trap:** "Event-driven means no coupling." Coupling moves into **the event schema**; renaming one field still breaks consumers.

::::deep[The ordering example, and adding features without touching the producer]
```text
Order ──OrderPlaced──▶ Kafka topic order-events
                         ├─▶ Payment      (group payment)
                         ├─▶ Notification (group notification)
                         ├─▶ Shipping     (group shipping)
                         └─▶ Loyalty      (group loyalty, added later, Order unchanged)
```

The newly added Loyalty service can read from old offsets to award points for orders placed before it existed, as long as retention still holds them. That's a real advantage of a log over API calls: new features are built on history that's already there.
::::
