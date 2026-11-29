---
title: "What is layered architecture, and why shouldn't you return JPA entities directly from an API?"
level: junior
access: free
order: 610
subtopic: architecture
tags: [architecture, layered, dto]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [hexagonal-ports-and-adapters, domain-model-vs-jpa-entity, architecture-rules-enforcement]
---

## Short answer

**Layered architecture** splits an application into layers by technical responsibility, usually **controller** (presentation), **service** (business), **repository** (persistence); **each layer only calls the one directly below**. A "closed layer" means requests must pass through it, with no skipping (controllers don't call repositories directly). **Don't return JPA entities from an API**: it **ties the API contract to the DB schema**, easily **leaks sensitive data**, and causes **lazy-loading errors and JSON cycles**.

## 1. What breaks when you return entities?

| Problem | Symptom |
|---|---|
| Coupling | renaming a column or splitting a table breaks clients |
| Data leaks | `passwordHash`, `internalNote` end up in JSON |
| Mass assignment | accepting an entity from a request: the client sends `"role":"ADMIN"` |
| Lazy loading | serialization calls `LAZY` getters → `LazyInitializationException`, or hidden N+1s with Open Session in View |
| Cycles | bidirectional `Order` ↔ `OrderItem` makes Jackson recurse forever |

## 2. What does a DTO look like?

```java
public record OrderResponse(String id, String status, BigDecimal total, List<ItemDto> items) {
    static OrderResponse from(Order o) { ... }   // explicit mapping, or MapStruct
}
```

Set **`spring.jpa.open-in-view=false`** so lazy errors show up early instead of becoming N+1s in production.

## 3. Package-by-layer or package-by-feature?

| Criterion | Package-by-layer | Package-by-feature |
|---|---|---|
| Structure | `controller/`, `service/`, `repository/` | `order/`, `payment/`, each with all three layers |
| One feature lives | spread across packages | in one place |
| Visibility | everything must be `public` | package-private classes possible |
| Extracting modules later | hard | a natural stepping stone |

You can combine them: **split by feature at the top, by layer inside**.

## Summary

- Layered: controller → service → repository, no skipping.
- Don't return entities: coupling, leaks, lazy loading, cycles.
- Separate DTOs for requests and responses.
- Turn off open-in-view; prefer package-by-feature.

## Follow-up questions

- **The downside of pure layering?** The business layer depends on persistence (JPA leaks into the domain); that's what motivates hexagonal/clean.
- **What is the sinkhole anti-pattern?** Layers that only pass calls through without doing anything; acceptable in small doses.
- **How does API versioning relate?** DTOs let the API be versioned independently of the DB schema.
- **Trap:** "DTOs are pointless duplication." They're a public contract with their own lifecycle, separate from the storage model.
