---
title: "Which principles do you follow when designing microservices?"
level: junior
access: free
order: 120
subtopic: boundaries
tags: [microservices, cohesion, coupling, design-principles]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, monolith-vs-microservices-tradeoffs, ddd-bounded-context-integration]
quiz:
  question: "A team made one service per DB table; now one feature means changing and deploying 5 services together. What does this signal?"
  options:
    - "Good design: the smaller the service, the more microservice it is"
    - "A distributed monolith: split by table instead of by business capability"
    - "Normal, just add one pipeline that deploys all 5 together"
    - "Missing circuit breakers is why the 5 services depend on each other"
  answer: 1
  why: "A service should own one business capability; splitting by table spreads one feature across many services and loses independent deploys. Circuit breakers stop failures spreading, they do not fix wrong boundaries."
  wrong:
    - "The measure is independent deploys, not size. Small services that must ship five at a time are split wrong."
    - "A shared pipeline only hides the symptom. The 5 services still change together, so they are still one block."
    - "Circuit breakers stop failures spreading at runtime. This coupling is in the design: one feature spans 5 services."
---

## Short answer

Each service handles **one business capability** (ordering, payment), with **high cohesion** inside and **loose coupling** outside. The rules follow: **own data**, **independent deploys**, **designed for failure**.

```mermaid
flowchart TD
  P["One business capability"] --> C["High cohesion inside"]
  P --> L["Loose coupling outside"]
  L --> D["Own DB, API or events"]
  L --> I["Independent deploys"]
  L --> F["Designed for failure"]
```

**3 points to say:**

1. One business capability, not one table.
2. Deploying together means wrong boundaries.
3. Design for failure from day one.

## 1. How big is "one job"?

Like a restaurant: kitchen, cashier and delivery each do their whole part.

- A service is **one business capability**, not a table or a CRUD operation.
- One service per table means a feature must change and deploy 5 services at once: that is a **distributed monolith**.

## 2. How do cohesion and coupling differ?

| | High cohesion | Loose coupling |
|---|---|---|
| About | inside one service | relations between services |
| Good sign | order logic lives together | changing Payment doesn't redeploy Order |
| Bad sign | one feature edits three services | reading another service's tables |

## 3. What concrete rules follow?

- **Own DB**: need data? Call an API or keep a copy from events.
- **Versioned contracts**: OpenAPI, `.proto`, event schemas; changes stay backward compatible.
- **Design for failure**: timeouts, bounded retries, circuit breakers, idempotent consumers.

## Follow-up questions

- **Two services always change together?** Merge them; the boundary is wrong.
- **Can services share libraries?** Technical ones yes; libraries with business entities no.
- **Trap:** "A circuit breaker removes tight coupling." Breakers stop failures spreading; they don't fix wrong boundaries.
