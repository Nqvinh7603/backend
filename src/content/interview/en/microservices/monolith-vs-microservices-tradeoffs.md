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

A monolith deploys as one unit. Microservices deploy separately, each owns its data, and they call each other over the network. Split when teams need independent deploys or one part needs very different scaling.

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

## 1. A method call becomes a network call

In a monolith, `payment.charge(order)` is a method call that takes nanoseconds. If it throws, the transaction rolls back and the order never existed.

Move payment to its own service and the same line becomes an HTTP request. It takes milliseconds, and after a timeout you don't know whether the money was taken. Two DBs share no transaction, so you add sagas and an outbox. Finding a bug needs tracing, and each service has its own pipeline and on-call.

In return, the payment team deploys when it is ready and waits for nobody.

## 2. Small teams should keep a modular monolith

A team of five devs with one product should keep a modular monolith: one artifact, clear modules inside, and no module reading another's tables. If a boundary turns out wrong, you refactor in one repo, which is far easier than moving data between two services.

Split once you can measure a reason, for example teams that have to wait for each other to deploy, or image processing that burns far more CPU than everything else.

## 3. Signs of a distributed monolith

The worst result is a distributed monolith: you pay for the network and still can't deploy separately. The signs:

- One feature needs several services deployed together, in the right order.
- Services read each other's tables, or are split by layer (a controller service, a DB service).
- Shared libraries hold business entities.

## Follow-up questions

- **How do you split a running monolith?** Strangler fig: move routes one by one through the gateway to new services.
- **Split services but share one DB to keep transactions?** They stay tied through the schema; change a column and the other side breaks.
- **Trap:** Split to make the system faster and it often gets slower, since every network call adds latency and one more place to fail.
