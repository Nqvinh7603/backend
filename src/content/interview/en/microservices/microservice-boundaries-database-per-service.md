---
title: "How do you define microservice boundaries, why should each service own its database, and what problems does that create?"
level: mid
access: free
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
---

## Short answer

Boundaries come from the **business**, not from tables or technical layers: **event storming** finds **bounded contexts**, and each context becomes a service **owned by one team**. Each service **owns its data**, because a shared DB turns the schema into a **hidden contract** and kills independent deploys.

```mermaid
flowchart TD
  E["Event storming with domain experts"] --> B["Bounded context"]
  B --> S["One service, one team"]
  S --> D["Service's own DB"]
  D -->|"another service needs data"| A["API or copy from events"]
```

**3 points to say:**

1. Draw boundaries by **business**: **event storming → bounded context**; never split by table or by technical layer.
2. **Database per service**: nobody reads or writes another service's tables; cross-service data goes via **API or a copy built from events**.
3. The price: **sagas** instead of cross-service transactions, **read models** instead of joins, accepting **eventual consistency**.

## 1. How do you find boundaries?

1. **Event storming** with people who know the business: list domain events (`OrderPlaced`, `PaymentCaptured`), group them by shared language.
2. Each group is a **bounded context**: inside it a word like "Product" has **exactly one meaning**.
3. Draw a **context map**: who is upstream, who is downstream, where an anti-corruption layer (shielding your model from the other side's) is needed.

## 2. What are the signs of a good boundary?

- A business change usually **touches only one service**.
- **Few cross-service transactions**; if every flow needs a long saga, the boundary may be wrong.
- **One team owns the service fully**: code, data, on-call.
- Avoid splitting by table (`user-service`, `address-service`) or by layer (`validation-service`): you get dense call chains.

## 3. Why not share a database?

| When tables are shared | Consequence |
|---|---|
| Changing a column | Everyone must coordinate → no independent deploys |
| One service runs a heavy query | Every service slows down |
| Anyone can write | Nobody truly owns the invariants |

## 4. How do other services get the data?

- Through an **API**, or a **local copy** updated from events (accepting a few seconds of lag).
- "Separate" can be just **a separate schema or user** on the same cluster, as long as nobody reads another service's data directly.

## 5. What problems does a database per service create?

| Problem | Usual remedy |
|---|---|
| No more cross-service transactions | **Saga** + compensation; publish events through an **outbox** |
| No joins across two DBs | API composition, a **read model** built from events (CQRS) |
| Duplicated, temporarily divergent data | Accept eventual consistency, with one side as the source of truth |
| No cross-service foreign keys | Check in the application, handle "deleted" events |
| System-wide reporting | CDC into a data warehouse |

## Follow-up questions

- **Reports that join data from many services?** A read model/CQRS, or a data warehouse fed by CDC.
- **How do boundaries relate to teams?** They mirror team structure (Conway's law); an oversized context gets split further by load or by team.
- **Trap:** "Smaller services are always better." Too small and you get a distributed monolith with dozens of network calls per request.

::::deep[Enforcing boundaries automatically in a modular monolith]
Before splitting into services, let a machine hold the boundaries: **ArchUnit** tests like "package `order` must not import `payment.internal`", or **Spring Modulith** declaring modules and verifying cross-module access, with tests per module. Once a boundary has stood for months without violations, splitting that module into a service is far less risky.
::::

::::deep[Example: placing an order when orders and stock live in two databases]
A monolith needs one transaction: create the order + decrement stock. Once split:

1. `order-service` writes the order as `PENDING` **and** an outbox record `OrderPlaced` in **the same transaction** of the order DB.
2. A relay (Debezium, or a job reading the outbox table) publishes the event to Kafka.
3. `inventory-service` reserves stock and writes the result with an outbox `StockReserved` or `StockRejected`; it is idempotent by `orderId`.
4. `order-service` consumes the event and moves the order to `CONFIRMED` or `CANCELLED`.

The user sees the order "processing" for a few hundred milliseconds: that is the visible cost of a database per service, and it needs agreeing with product up front.
::::
