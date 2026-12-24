---
title: "How do a monolith and microservices differ, and when should you split?"
level: junior
access: free
order: 110
subtopic: boundaries
tags: [microservices, monolith, architecture]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, strangler-fig-monolith-migration, sync-vs-async-service-communication]
quiz:
  question: "A 5-dev startup with one product and low load wants microservices because it sounds more modern. Best advice?"
  options:
    - "Split from day one, because splitting later is much harder"
    - "Split by technical layer: one controller service, one DB service"
    - "Split into services but share one DB to keep transactions"
    - "Keep a modular monolith; split for many teams or different scaling"
  answer: 3
  why: "Microservices trade code complexity for distributed complexity; the reasons to split are organizational (teams needing independent deploys) or different scaling needs. Splitting by layer or sharing a DB just builds a distributed monolith."
  wrong:
    - "Splitting early pays the distributed-systems cost before boundaries are clear. A well-modularised monolith splits later without much pain."
    - "Splitting by layer means every feature changes all services together. Boundaries should follow the business."
    - "A shared DB keeps the services coupled through the schema, with no independent deploys: a distributed monolith."
---

## Short answer

A **monolith** deploys as one unit, with method calls inside. **Microservices** deploy independently, each owns its data, and they call each other over the network. Split when **many teams need independent deploys** or parts **need different scaling**.

```mermaid
flowchart TD
  S["New project"] --> M["Modular monolith"]
  M --> Q["A measurable reason?"]
  Q -->|"teams wait on deploys"| T["Split along team lines"]
  Q -->|"one part has very different load"| X["Split it, scale it alone"]
  Q -->|"not measured yet"| O["Measure, optimize first"]
```

**3 points to say:**

1. Trade code complexity for distributed complexity.
2. Start with a modular monolith.
3. Avoid the distributed monolith.

## 1. How do the two differ?

A monolith is one house: rooms are a few steps apart. Microservices are a row of houses: more independence, but visiting means going out on the street.

| | Monolith | Microservices |
|---|---|---|
| Deploy | one artifact | one pipeline per service |
| Calls | method call, nanoseconds | HTTP, messages: milliseconds, can fail |
| Transactions | ACID in one DB | sagas, outbox, lagging data |
| Operations | simple | tracing, discovery, on-call per service |

## 2. How should a new project start?

- A **modular monolith**: clear modules that don't touch each other's tables.
- Split a module into a service when there is a **measurable reason**: teams waiting on each other's deploys, or one part with very different load.

## 3. What is a distributed monolith?

Many services that are still **tightly bound**, the worst of both. Signs:

- One feature needs several services deployed together, in order.
- Services read each other's tables, or are split by layer (a controller service, a DB service).
- Shared libraries hold business entities.

## Follow-up questions

- **How do you split a running monolith?** Strangler fig: move routes one by one through the gateway to new services.
- **Split services but share one DB to keep transactions?** Still a distributed monolith: change a column and the other side breaks.
- **Trap:** "Microservices make the system faster." Every network hop adds latency and another place to fail.
