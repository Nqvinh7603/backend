---
title: "What is a bounded context, and how do two contexts communicate without tight coupling?"
level: senior
access: pro
order: 730
subtopic: ddd
tags: [ddd, bounded-context, integration]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, adapter-pattern-vs-facade-decorator, spring-eventlistener-vs-transactional]
---

## Short answer

A **bounded context** is a boundary within which **one model and its ubiquitous language** **mean the same thing consistently**. "Product" in Catalog (descriptions, images), Inventory (stock per warehouse) and Billing (price, tax) are **three different concepts**; forcing them into one giant `Product` class is a source of coupling. Two contexts talk through **a narrow contract**: a public API or integration events, with an **anti-corruption layer** translating the other side's model, and **no shared DB tables or entities**.

## 1. Synchronous or asynchronous integration?

| Approach | How it works | Trade-off |
|---|---|---|
| Synchronous (REST/gRPC) | A calls B's API; A's ACL/adapter translates B's DTOs | simple; temporal coupling (if B is down, so is A) |
| Asynchronous (events) | B publishes `OrderPlaced` (a versioned integration event with only the needed data); A keeps a local copy of what it needs | loose, resilient; eventual consistency |

Use an **outbox** to publish events in the same transaction as the data change.

## 2. Which relationships does a context map describe?

| Relationship | Meaning |
|---|---|
| Customer/Supplier | the upstream listens to the downstream's needs |
| Conformist | the downstream accepts the upstream model (often with large external systems) |
| Anti-corruption layer | the downstream translates to protect itself |
| Open host service / Published language | the upstream offers a standard API/schema to many clients |
| Shared kernel | a small shared part of the model, requiring tight coordination |

## 3. What should you avoid?

- **Sharing a database**: another context's tables become a hidden API nobody dares change.
- **Sharing an entity library** between services.
- **Events carrying whole internal entities**.

## 4. Is one bounded context one service?

Not necessarily. A bounded context is **a model boundary**, a natural candidate for a module or microservice. **A modular monolith** (Spring Modulith) with one module per context is a good first step.

## Summary

- Bounded context = where one model means one thing.
- The same word can be three concepts in three contexts.
- Communicate via APIs or integration events, with an ACL; never a shared DB.
- A context is a model boundary, not necessarily a deployment boundary.

## Follow-up questions

- **Domain event vs integration event?** Domain events are used inside a context; integration events are a public contract between contexts.
- **How do you find boundaries?** Event storming, places where words change meaning, team structure (Conway).
- **Evolving event schemas?** Add optional fields, use a schema registry, make consumers tolerate unknown fields.
- **Trap:** "One bounded context = one microservice." It's a model boundary; it can be deployed as a module in a monolith.

::::deep[Example: one "Customer", three models, and what an ACL looks like]
```java
// Sales context
record Customer(String id, String name, BigDecimal creditLimit, String discountTier) {}
// Support context
record Customer(String id, String name, String supportPlan, int priorityLevel) {}
// Shipping context
record Customer(String id, String name, Address shippingAddress, String preferredCarrier) {}
```

Only `id` is shared; each context keeps exactly what its business needs. Merge them into one 15-field class and every team has to coordinate whenever a field changes.

An anti-corruption layer is a small adapter on the downstream side:

```java
@Component
class OrderTranslator {                       // inside Shipping
    ShippingOrder from(OrderResponse o) {      // the Order service's DTO
        return new ShippingOrder(o.id(), o.shippingAddress(), totalWeight(o.items()));
    }
}
```

When Order changes its response, only `OrderTranslator` changes; the rest of Shipping never notices.
::::
