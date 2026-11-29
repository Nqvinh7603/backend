---
title: "Which principles do you follow when designing microservices?"
level: junior
access: free
order: 120
subtopic: boundaries
tags: [microservices, cohesion, coupling, design-principles]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, monolith-vs-microservices-tradeoffs, ddd-bounded-context-integration]
---

## Short answer

Three foundations: each service owns **one business capability** (single responsibility), is **highly cohesive** inside and **loosely coupled** to the outside. Concrete rules follow from them: **each service owns its data**, talks only through **APIs or events**, is **deployed independently**, and is **designed for failure**.

## 1. How big is "one thing"?

- One **business capability** (ordering, payment, shipping), not one table or one CRUD operation.
- Too small ("a tax service", "a send-order-email service") creates long call chains and a distributed monolith.

```java
// Wrong: OrderService does three other services' jobs
void placeOrder(Order o) {
    validateUser(o);      // User's job
    chargeCard(o);        // Payment's job
    sendEmail(o);         // Notification's job
    orders.save(o);
}
```

## 2. How do cohesion and coupling differ?

| | High cohesion | Loose coupling |
|---|---|---|
| About | Inside one service | Relationships between services |
| Good sign | Order logic (create, cancel, compute totals) lives together | Changing Payment doesn't require redeploying Order |
| Bad sign | One feature means editing three services | Reading another service's tables directly |

## 3. Which concrete rules follow?

- **Database per service**: nobody else reads your tables; if they need data, they call an API or keep a copy from events.
- **Clear, versioned contracts**: OpenAPI, `.proto`, event schemas; changes must be backward compatible.
- **Independent deploys**: one pipeline per service; needing to deploy together is a problem.
- **Design for failure**: timeouts, bounded retries, circuit breakers, idempotent consumers.
- **Observable**: logs with a `traceId`, metrics, health checks from day one.
- **A team owns the service**: one team is responsible from code to operations.

## Summary

- One service = one business capability.
- High cohesion inside, loose coupling outside.
- Own data, communicate via APIs/events, versioned contracts.
- Independent deploys, designed for failure, observable.

## Follow-up questions

- **What if two services always change together?** Merge them; the boundary is in the wrong place.
- **Can services share libraries?** Technical libraries (logging, HTTP clients), yes; libraries holding business entities, no.
- **Trap:** "The smaller the service, the more microservice-y." Size isn't the goal; changing and deploying independently is.

::::deep[Smart endpoints, dumb pipes]
Business logic lives in the services, while the pipes (HTTP, Kafka) just move data. The opposite is the old ESB style: a broker or gateway holding business routing rules, transforming messages, orchestrating processes. It is fast at first but becomes the place every team queues up to change. Putting business orchestration in the gateway or in broker configuration is a sign you're walking down that road again.
::::
