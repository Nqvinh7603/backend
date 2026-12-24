---
title: "When should you not apply DDD or clean architecture, and how do you stay simple without closing off the future?"
level: senior
access: pro_only
order: 840
subtopic: ddd
tags: [architecture, ddd, trade-off]
posts: [ddd-va-cau-truc-package, kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [domain-model-vs-jpa-entity, functional-vs-non-functional-requirements, architecture-tradeoffs-with-business]
quiz:
  question: "A small startup, mostly CRUD, product-market fit still unclear. What is worth doing from day one?"
  options:
    - "Split a microservice per business area so each can scale later"
    - "Apply full tactical DDD: aggregates and domain events in every module"
    - "Separate interfaces and mapping for every layer so things are easy to swap"
    - "Modularize by business area with clear dependency direction in one monolith"
  answer: 3
  why: "Module boundaries and dependency direction are cheap now but hard to fix later, so do them first. Microservices, tactical DDD or interfaces everywhere are big costs you can add when needed."
  wrong:
    - "Microservices add heavy deploy and operations cost before you even know what needs to scale."
    - "CRUD has almost no rules for aggregates or domain events to protect, so they only add layers and code."
    - "Single-implementation interfaces and repeated mapping are a real cost for a swap that rarely happens."
---

## Short answer

**Don't apply full DDD or clean architecture** to simple CRUD, an unproven product or a small team: they cost many layers and mappings. **Just modularize by business area from day one**.

```mermaid
flowchart TD
  Q["Complex, long-lived<br/>business logic?"] -->|"No: CRUD, prototype"| S["Simple architecture"]
  Q -->|"Yes: core domain"| D["Tactical DDD"]
  S --> M["Still modularize<br/>by business area"]
  D --> M
```

**3 points to say:**

1. Use tactical DDD only in the core domain.
2. Do now what is cheap but hard to change later.
3. Modular monolith first, microservices later.

## 1. What does over-engineering look like?

Like pouring foundations for a 20-storey tower under a drinks kiosk: expensive and never used.
- `OrderService` + `OrderServiceImpl` + `OrderPort` + 3 mappers **for one CRUD form**.
- An interface "in case we change the DB" that never changes.
- Microservices for a team of 4.

## 2. Which DDD is worth it?

| Part | Includes | When |
|---|---|---|
| Strategic | business boundaries, a shared language with the business | almost always, cheap |
| Tactical | aggregates, domain events, value objects | only in a **core domain** with complex rules |

Supporting parts like user management or email: plain CRUD or off the shelf.

## 3. How do you stay simple without closing doors?

| Do now (cheap, hard to change later) | Later (expensive, easy to add later) |
|---|---|
| Packages by business area | Splitting microservices |
| No tables shared between modules | Event sourcing, CQRS |
| Ports for outside systems (payments, mail) | Interfaces for every internal service |
| DTOs separate from entities | Distributed cache, sharding |

## Follow-up questions

- **Does YAGNI mean skipping quality?** No: tests and module boundaries still matter.
- **Which decisions need careful thought?** Hard-to-reverse ones: data schema, public APIs.
- **Trap:** "Good architecture is flexible for any change." Flexibility in every direction is expensive; prepare only for likely changes.
