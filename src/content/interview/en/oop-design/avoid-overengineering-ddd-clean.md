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

Simple CRUD or an unproven product doesn't need full DDD or clean architecture yet, because every extra layer has to be written and maintained. Still split modules by business area from day one.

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

## 1. Three mappers behind a CRUD form is over-engineering

Say you add a `note` field to an order screen that only creates, edits and deletes. Behind it sit `OrderService`, `OrderServiceImpl`, `OrderPort` and three mappers, so one field is declared again layer by layer, with no business rule to protect.

An interface written in case the DB changes, or microservices for a team of four, are signs of the same thing.

## 2. Strategic and tactical DDD have different costs

The strategic part is business boundaries and a language shared with the business people. It takes a few conversations and little code, so almost every project should do it.

The tactical part is aggregates, value objects and domain events. Keep it for the core domain, where rules are complex and change often, such as fee calculation or loan approval. For user management or email, write plain CRUD or use an existing service.

## 3. Module boundaries now, microservices later

A few things cost almost nothing early and are very hard to fix once left alone:

- packages by business area, with no module reading another module's tables;
- DTOs separate from entities;
- ports in front of outside systems such as payments and mail.

Microservices, CQRS, event sourcing and sharding are expensive and can be added later. When one module really needs to scale on its own, the existing boundary lets you take just that module out of the monolith.

## Follow-up questions

- **Does YAGNI mean skipping quality?** No: tests and module boundaries still matter.
- **Which decisions need careful thought?** Hard-to-reverse ones: data schema, public APIs.
- **Trap:** An architecture flexible enough for any change makes you pay for changes that never come. Prepare only for the likely ones.
