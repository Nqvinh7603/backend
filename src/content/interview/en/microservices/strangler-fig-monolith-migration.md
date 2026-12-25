---
status: hidden
title: "How would you split a monolith running in production into microservices, step by step?"
level: senior
access: pro
order: 140
subtopic: boundaries
tier: extended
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
  wrong:
    - "Data is the hardest part to roll back. Splitting the DB before the new service has taken real traffic is the riskiest first step."
    - "The two writes share no transaction: one failing leaves the DBs diverged unnoticed. CDC reads the log, so it misses nothing."
    - "Sharing the DB forever keeps the new service tied to the monolith's schema, with no independent deploy or scaling."
---

## Short answer

**Strangler fig**: put a **gateway** in front of the monolith, extract **one part at a time** into services, shift traffic gradually and **always keep a way back**. **Data moves last** because it is hardest to roll back.

```mermaid
flowchart TD
  U["Client"] --> G["Gateway, routing by route"]
  G -->|"remaining routes"| M["Monolith"]
  G -->|"traffic shifted gradually"| S["New service"]
  M -->|"CDC syncs data"| S
```

**3 points to say:**

1. Modular monolith first.
2. One part at a time, traffic shifted gradually.
3. Data moves last.

## 1. What are the steps?

Like a strangler fig tree: new roots grow around the old tree until the old one is no longer needed.

1. **Have a measurable reason** (teams waiting on deploys, separate scaling); without one, stop at a modular monolith.
2. **Modularize inside the monolith**: forbid cross-module table access (ArchUnit, Spring Modulith).
3. **Gateway in front** so routes can move one by one.
4. **Extract peripheral parts first** (notifications, reports), the core later.
5. **Shift traffic gradually** (1% → 10% → 100%), watching errors and latency.

## 2. In what order does data move?

1. The new service reads a **copy synced via CDC** (Debezium) from the old tables.
2. **Shadow read**: call both, return the old result, log differences.
3. **Switch reads**, then **switch writes** to the new service.
4. **Delete** the old tables and code.

No **dual writes** in code (writing both DBs): when one side fails, they drift apart.

## Follow-up questions

- **A part that can't be split by route?** **Branch by abstraction**: put an interface in the monolith and gradually swap the implementation to call the new service.
- **How do you know a part is done?** The monolith no longer has its code or tables; the service deploys independently.
- **Trap:** "A rewrite from scratch is faster." The old system keeps changing during the rewrite, and cut-over day is a huge risk.
