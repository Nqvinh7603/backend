---
title: "How do you define microservice boundaries, why should each service own its database, and what problems does that create?"
level: mid
access: pro
order: 130
subtopic: boundaries
tags: [microservices, ddd, bounded-context, database]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, strangler-fig-monolith-migration, sync-vs-async-service-communication]
quiz:
  question: "The reporting service needs order data, so it reads the order service's `orders` table directly. What is the main problem?"
  options:
    - "The schema becomes a hidden contract: change a column and the other side breaks"
    - "Fine if it only reads; only cross-service writes break the boundary"
    - "It is just slower than an API call, with no design risk otherwise"
    - "It is only wrong when the two services use different languages"
  answer: 0
  why: "Even cross-service reads turn the schema into a hidden contract, so the order team can no longer change its table freely or deploy independently. Shared data must go through an API or a copy built from events."
  wrong:
    - "Reading alone already depends on table and column names. When the order team changes the schema, reports break."
    - "Reading the DB directly is usually faster than an API call. The cost is coupling to the schema, not speed."
    - "Language is irrelevant. Two Java services are still coupled through the schema of `orders`."
---

## Short answer

Service boundaries come from the **business**, not from tables or technical layers. Each service **owns its data**; a shared DB turns the schema into a **hidden contract** and kills independent deploys.

```mermaid
flowchart TD
  E["Event storming with the business"] --> B["Bounded context"]
  B --> S["One service, one team"]
  S --> D["The service's own DB"]
  D -->|"other services need data"| A["API or a copy built from events"]
```

**3 points to say:**

1. Split by business, not by table.
2. Never read another service's tables directly.
3. The price: sagas, lagging data.

## 1. How do you find boundaries?

Like company departments: accounting keeps its books, the warehouse keeps its own.

1. **Event storming**: list events with domain experts (`OrderPlaced`, `PaymentCaptured`), then group them.
2. Each group is a **bounded context**: inside it a word like "Product" has **one meaning**.
3. A good boundary: a business change usually **touches one service**, owned by **one team**.

## 2. Why not share a database?

| With shared tables | Result |
|---|---|
| Change one column | ask every team, lose independent deploys |
| Anyone can write | nobody really owns the data's rules |

Read-only access is no better: the schema has become a hidden contract. Cross-service data goes through an **API** or a **copy built from events**.

## 3. What problems does a separate DB create?

| Problem | Usual fix |
|---|---|
| No cross-service transaction | **saga** + outbox |
| No join across two DBs | a **read model** built from events |

## Follow-up questions

- **Does a separate DB mean a separate machine?** No: a separate schema or user on the same cluster works, as long as nobody reads across.
- **How do boundaries relate to teams?** They mirror team structure (Conway's law).
- **Trap:** "The smaller the service, the better." Too small becomes a distributed monolith with dozens of network calls per request.
