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

Each service covers one whole business capability, owns its data and can be deployed alone. Inside, things belong together (high cohesion); outside, it depends on little (loose coupling).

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

## 1. Splitting by table creates a distributed monolith

A team turned each table into a service: `orders`, `order_items`, `coupons`, `prices`, `customers`. When they add discount codes, they open five pull requests and have to deploy all five together. The system is still one block, with a network in the middle. People call this a distributed monolith.

Group it by business instead, and orders, line items and discount rules sit in one order service. The same feature takes one pull request.

## 2. Checking boundaries with cohesion and coupling

Ask first whether the logic for orders lives in one place. If it does, cohesion is high. If a small feature means editing three services, the logic has been torn apart.

Then ask whether changing the payment service forces you to redeploy the order service. If it doesn't, coupling is loose. What usually tightens it again is reading another service's tables directly.

## 3. Keeping deploys independent

- When you need another service's data, call its API or keep a copy built from events.
- Contracts (OpenAPI, `.proto`, event schemas) are versioned, and changes stay backward compatible so old clients keep working.
- Outgoing calls have a timeout, bounded retries and a circuit breaker. Consumers must cope with duplicate messages.

## Follow-up questions

- **What if two services always change together?** Merge them; the boundary is in the wrong place.
- **Can services share libraries?** Technical ones such as logging, yes. Don't share business entities, since changing one field forces every service to upgrade.
- **Trap:** Add circuit breakers to cure tight coupling, and failures spread less, but one feature still means changing five services.
