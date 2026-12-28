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

Use the strangler fig pattern: put a gateway in front of the monolith, extract one part at a time and shift traffic gradually. Data moves last because it is the hardest to roll back.

```mermaid
flowchart TD
  U["Client"] --> G["Gateway, routing by route"]
  G -->|"remaining routes"| M["Monolith"]
  G -->|"traffic shifted gradually"| S["New service"]
  M -->|"CDC syncs data"| S
```

**3 points to say:**

1. Split modules inside the monolith first.
2. Extract one part at a time, raise traffic gradually.
3. Data moves last, and every step is compared.

## 1. Split modules, then put a gateway in front

On the day the gateway goes live, every route still points to the monolith. From then on, each route can move to a new service through configuration.

Before that you need a measurable reason, such as teams waiting on each other to deploy, or one part that has to scale on its own. Without one, stop at a modular monolith. With one, split the monolith into modules and forbid them from reading each other's tables.

## 2. Extract peripheral parts, raise traffic from 1% to 100%

Notifications or reports are a good start, since a bug there does little harm to orders. The gateway sends 1% of requests to the new service, then 10%, then 100%. At each level compare error rate and latency with the monolith, and send traffic back if they get worse.

## 3. Moving the data with CDC and shadow reads

1. CDC (Debezium) reads the old DB's log and syncs it to the new DB.
2. Shadow read: call both sides, return the old result, log differences.
3. Once results match, switch reads, and only then switch writes.
4. Once it runs steadily, delete the old tables and code.

Don't have the code write to both DBs itself (dual write): if one write fails, the data drifts apart. After writes have switched, you can only roll back if you sync changes back to the old DB.

## Follow-up questions

- **What about a part you can't split by route?** Use branch by abstraction: put an interface in the monolith, then gradually switch its implementation to the new service.
- **When is a part done?** When the monolith has none of its code or tables left.
- **Trap:** In a full rewrite the old system keeps changing while you write, and every bug surfaces on cut-over day.
