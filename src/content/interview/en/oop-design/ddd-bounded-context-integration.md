---
title: "What is a bounded context, and how do two contexts communicate without tight coupling?"
level: senior
access: pro
order: 330
tags: [ddd, bounded-context, integration]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, adapter-pattern-vs-facade-decorator, spring-eventlistener-vs-transactional]
---

## Short answer

A bounded context is a boundary within which a model and its ubiquitous language have one consistent meaning. "Product" in Catalog (description, images), Inventory (stock per warehouse) and Billing (price, tax) are three different concepts; forcing them into one giant `Product` class is a source of coupling. Two contexts talk through a narrow contract: a public API or integration events, with an anti-corruption layer translating the other side's model into yours — no shared DB tables or entities.

## Deep dive

### Integration styles
- **Synchronous (REST/gRPC)**: context A calls B's API; A has an ACL/adapter translating B's DTOs into A's concepts. Simple, but temporally coupled (if B is down, so is A).
- **Asynchronous (events)**: B publishes `OrderPlaced` (an integration event, versioned schema, only the data needed); A consumes it and keeps a local copy of what it needs. Loose coupling and resilience, at the price of eventual consistency.
- Use an outbox to publish events in the same transaction as the data change.

### Context map — relationships between teams
| Relationship | Meaning |
|---|---|
| Customer/Supplier | Upstream listens to downstream's needs |
| Conformist | Downstream accepts upstream's model (often with big external systems) |
| Anti-corruption layer | Downstream translates to protect itself |
| Open host service / Published language | Upstream offers a standard API/schema for many clients |
| Shared kernel | A small shared piece of model, requiring tight coordination |

### Avoid
Sharing a database (another context's tables become a hidden API nobody dares change); sharing an entity library across services; events carrying full internal entities.

A bounded context is a natural candidate for a module or microservice boundary, but one context needn't be one service — a modular monolith (Spring Modulith) with one module per context is a good start.

## Tips & follow-ups

- Distinguish domain events (inside a context) from integration events (a public contract between contexts).
- Finding boundaries: event storming, places where words change meaning, team structure (Conway).
- Senior angle: describe event schema evolution (optional fields, schema registry, consumers tolerant of unknown fields).
- **Common misconception:** "One bounded context = one microservice." It's a model boundary; deployment can be a module in a monolith.
