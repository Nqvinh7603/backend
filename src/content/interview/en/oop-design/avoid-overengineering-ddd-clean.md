---
title: "When should you not apply DDD or clean architecture, and how do you stay simple without closing off the future?"
level: senior
access: pro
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
---

## Short answer

**Don't apply the full** DDD or clean architecture when the domain is **simple CRUD**, the product is still searching for product-market fit, the team is small and new to it, or the code is short-lived, because they **have a cost** (more layers, mapping, interfaces). Stay simple but open: **modularize by business area from day one**.

```mermaid
flowchart TD
  Q["Complex, long-lived<br/>business logic?"] -->|"No: CRUD, prototype"| S["Simple architecture"]
  Q -->|"Yes: core domain"| D["Tactical DDD"]
  S --> M["Still modularize<br/>by business area"]
  D --> M
```

**3 points to say:**

1. **Strategic DDD** (bounded contexts, shared language) is almost always worth it; **tactical** only in the **core domain**.
2. **Do now what is cheap now but hard to change later** (module boundaries, dependency direction); **defer what is easy to add later**.
3. **Modular monolith first**, microservices later; flexibility in every direction is expensive.

## 1. How does strategic DDD differ from tactical DDD?

| Criterion | Strategic | Tactical |
|---|---|---|
| Includes | bounded contexts, ubiquitous language, context maps | aggregates, domain events, repositories, value objects |
| Cost | low: talk to domain experts, draw boundaries | high: more layers, mapping |
| Where | almost always useful | only in the **core domain** with complex rules |

Supporting/generic subdomains (user management, email): use CRUD or buy off the shelf.

## 2. What are the signs of over-engineering?

- `OrderService` + `OrderServiceImpl` + `OrderUseCase` + `OrderPort` + 3 mappers **for a CRUD form**.
- Abstractions for things that never change ("in case we switch databases").
- Microservices for a team of four.

## 3. How do you stay simple without closing doors?

| Do now (cheap, hard to fix later) | Defer (expensive, easy to add later) |
|---|---|
| Package-by-feature, clear modules | Splitting into microservices |
| No shared tables between modules | Event sourcing, full CQRS |
| Non-sequential IDs (UUID/ULID) if needed | Distributed caching, sharding |
| Ports for external systems (payment, mail) | Interfaces for internal services |
| API versioning, DTOs separate from entities | A message broker for everything |

## 4. Which decisions need careful thought?

- **One-way doors** (hard to reverse): data schemas, public API contracts, data boundaries. Think hard.
- **Two-way doors**: move fast and fix later.
- **A modular monolith** is a good default: split services once the boundaries are proven.

## Follow-up questions

- **Does YAGNI mean skipping quality?** No: tests and module boundaries are still needed.
- **How do you sound experienced?** "I didn't use X here because of Y", plus an example of simplifying an over-designed system with improved numbers (lead time, files touched per PR).
- **Trap:** "Good architecture is flexible for every change." Flexibility in every direction is expensive; pick the directions of change that are likely.
