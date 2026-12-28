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

Split services by business area and let each one own its data. With a shared DB, changing a column breaks someone else. With separate DBs, you lose transactions and joins across services.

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

## 1. Finding boundaries with bounded contexts

To the sales team, a Product is a name, a photo and a price. To the warehouse it is a quantity and a shelf. The boundary usually runs between those two meanings. The area where each word has a single meaning is called a bounded context.

To find these areas, sit down with people who know the business, list events (`OrderPlaced`, `PaymentCaptured`) and group them, which is called event storming. If the split is sound, most business changes touch one service, owned by one team.

## 2. Why not to read another service's tables

The reporting service reads the `orders` table directly. The order team renames `total` to `total_amount`, deploys, and reports start failing. The schema has become a hidden contract: every table change means asking every team, and independent deploys are gone.

That is with reads alone. Letting others write is worse, because nobody can enforce the data's rules. Whoever needs the data should call an API or keep a copy built from events.

## 3. Separate DBs lose transactions and joins

Ordering and payment no longer share a transaction. If payment fails, some step has to cancel the order: that is a saga, usually paired with an outbox so events aren't lost.

The `JOIN` between orders and customers stops working too. A screen that needs both reads from a table prepared from events (a read model), and accepts a little lag.

## Follow-up questions

- **Does a separate DB need a separate machine?** No. A separate schema and user will do, as long as nobody reads across.
- **What do boundaries have to do with teams?** Systems tend to mirror team structure (Conway's law), so a split that ignores it leaves teams waiting on each other.
- **Trap:** Keep splitting smaller and smaller, and one request needs dozens of network calls while the services still have to ship together.
