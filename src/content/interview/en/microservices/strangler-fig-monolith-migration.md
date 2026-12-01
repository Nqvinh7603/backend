---
title: "How would you split a monolith running in production into microservices, step by step?"
level: senior
access: pro
order: 140
subtopic: boundaries
tags: [microservices, migration, strangler-fig]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, microservice-boundaries-database-per-service, kafka-dual-write-outbox]
quiz:
  question: "You are extracting the payment module from a monolith with the strangler fig pattern. When and how should the data move?"
  options:
    - "Split the DB first, before moving any traffic"
    - "Dual write in code: write both the old and new DB from the start"
    - "Last: CDC, shadow reads, switch reads, then switch writes"
    - "Share the old DB forever so nothing needs syncing"
  answer: 2
  why: "Data is the hardest part to roll back, so it moves last in verified steps: CDC, shadow reads, switch reads, then switch writes. Dual writes in code drift apart when one side fails."
---

## Short answer

**Modular monolith first** to make boundaries clear in code, then **strangler fig**: put a **gateway** in front, carve out **one piece at a time** as a service, shift traffic gradually and **always keep a way back**. **Data moves last**: CDC, shadow reads, switch reads, then switch writes.

```mermaid
flowchart TD
  U["Client"] --> G["Gateway, routing per route"]
  G -->|"remaining routes"| M["Monolith"]
  G -->|"traffic shifts gradually"| S["New service"]
  M -->|"CDC syncs data"| S
```

**3 points to say:**

1. **Modular monolith first**; split only with a **measurable reason** (deploys blocked by other teams, separate scaling).
2. **Strangler fig**: gateway in front, carve out **one piece at a time**, **peripheral parts first**, shift traffic gradually (1% → 10% → 100%), every step **reversible**.
3. **Data moves last**: **CDC → shadow read → switch reads → switch writes → delete the old**; no dual writes in code.

## 1. What are the steps?

1. **Measure and pick a reason**: which part deploys slowly because of other teams, which needs separate scaling. Without a measurable reason, **stop at the modular monolith**.
2. **Modularise inside the monolith**: packages per bounded context, no cross-module table access (ArchUnit, Spring Modulith), communication via interfaces or internal events.
3. **Gateway/routing in front** so routes can move one by one.
4. **Split peripheral parts first** (notifications, reports) to practise pipelines, observability, on-call; the core comes later.
5. **Shift traffic gradually** with feature flags or route percentages (1% → 10% → 100%), watching error rate and latency.

## 2. In what order does the data move?

1. The new service reads **a CDC-synced copy** (Debezium) of the old tables.
2. **Shadow reads**: call both, return the old result, log differences.
3. **Move reads** to the new service.
4. **Move writes**; the monolith reads through the API or events.
5. **Delete** the old tables/code once traffic has been zero for a while.

## 3. What are the main risks?

- **Dual writes** during the transition: use an outbox or CDC, never write to two places in code.
- **Old transactions now span services**: you need a saga, or keep that part together.
- **Splitting too much at once** → a distributed monolith.

## Follow-up questions

- **How do you know a part is fully extracted?** The monolith has none of its code or tables; the service deploys independently without coordination.
- **Parts you can't split by route?** **Branch by abstraction**: put an interface inside the monolith and gradually switch the implementation to call the new service.
- **Trap:** "A big-bang rewrite is faster." The old system keeps changing during the rewrite, and cut-over day is a huge risk.

::::deep[Write success criteria before shifting traffic]
Before each step, 1% → 10% → 100%, write the thresholds down: error rate no more than 0.1 points above the old version, p99 up no more than 20%, shadow-read mismatch rate below 0.01%. Cross one and you roll back to the old version with the flag, rather than hot-fixing on real traffic. With numbers agreed in advance, deciding to proceed or stop is no longer gut feel.
::::
