---
title: "When should you not apply DDD or clean architecture, and how do you stay simple without closing off the future?"
level: senior
access: pro
order: 350
tags: [architecture, ddd, trade-off]
posts: [ddd-va-cau-truc-package, kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [domain-model-vs-jpa-entity, architectural-drivers-nfr, architecture-tradeoffs-with-business]
---

## Short answer

Don't apply them fully when the business is simple (CRUD, admin tools, reports), the product is still searching for product-market fit, the team is small and unfamiliar with them, or code is short-lived (prototypes, migration scripts). Tactical DDD and clean architecture have costs: more layers, mapping, interfaces. To stay simple yet open: modularize by business area from day one, keep clear boundaries and correct dependency direction where it matters, and defer hard-to-reverse decisions.

## Deep dive

### Strategic vs tactical DDD
- **Strategic** (bounded contexts, ubiquitous language, context maps) is almost always useful and cheap: it's talking to domain experts and drawing boundaries.
- **Tactical** (aggregates, domain events, repositories, rich value objects) only pays off in the **core domain** — the part that creates competitive advantage with complex rules. Supporting/generic subdomains (user management, email) use CRUD or off-the-shelf tools.

### Signs of over-engineering
- `OrderService` + `OrderServiceImpl` + `OrderUseCase` + `OrderPort` + 3 mappers for a CRUD form.
- Abstractions for things that never change ("in case we switch databases").
- Microservices for a 4-person team.

### Simple without closing doors
| Do now (cheap, hard to fix later) | Defer (expensive, easy to add later) |
|---|---|
| Package-by-feature, clear modules | Splitting into microservices |
| No table sharing between modules | Event sourcing, full CQRS |
| Non-sequential IDs (UUID/ULID) if needed | Distributed caching, sharding |
| Ports for external systems (payment, mail) | Interfaces for internal services |
| API versioning, DTOs separate from entities | A message broker for everything |

Principle: distinguish "one-way door" decisions (hard to reverse: data schema, public API contracts, data ownership boundaries) that deserve care, from "two-way doors" you make quickly and revisit. A modular monolith is a good default: split later, once boundaries are proven.

## Tips & follow-ups

- Saying "I didn't use X here because Y" shows more maturity than listing patterns.
- YAGNI doesn't mean skipping quality: tests and module boundaries still matter.
- Senior angle: share an example of simplifying an over-designed system and the measured gain (lead time, files touched per PR).
- **Common misconception:** "Good architecture is flexible for any change." Flexibility in every direction is expensive; pick the axes of change that are likely.
