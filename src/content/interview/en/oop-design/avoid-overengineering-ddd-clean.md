---
title: "When should you not apply DDD or clean architecture, and how do you stay simple without closing off the future?"
level: senior
access: pro
order: 650
subtopic: architecture
tags: [architecture, ddd, trade-off]
posts: [ddd-va-cau-truc-package, kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [domain-model-vs-jpa-entity, functional-vs-non-functional-requirements, architecture-tradeoffs-with-business]
---

## Short answer

**Don't apply them fully** when the business logic is simple (CRUD, admin tools, reports), the product is still looking for product-market fit, the team is small and new to them, or the code is short-lived (prototypes, migration scripts). Tactical DDD and clean architecture **have a cost**: more layers, mapping, interfaces. Stay simple yet open: **modularize by business capability from day one**, keep **boundaries and dependency direction right where it matters**, and **defer decisions that are easy to add later**.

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

## Summary

- Strategic DDD is almost always worth it; tactical only in the core domain.
- Simple CRUD doesn't need five layers.
- Do now what's cheap but hard to fix later; defer what's expensive but easy to add.
- Modular monolith first, microservices later.

## Follow-up questions

- **Does YAGNI mean skipping quality?** No: tests and module boundaries are still needed.
- **How do you sound experienced?** "I didn't use X here because of Y", plus an example of simplifying an over-designed system with improved numbers (lead time, files touched per PR).
- **Trap:** "Good architecture is flexible for every change." Flexibility in every direction is expensive; pick the directions of change that are likely.
