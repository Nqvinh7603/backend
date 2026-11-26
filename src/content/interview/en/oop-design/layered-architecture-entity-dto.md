---
title: "What is layered architecture, and why shouldn't you return JPA entities directly from an API?"
level: junior
access: free
order: 280
tags: [architecture, layered, dto]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [hexagonal-ports-and-adapters, domain-model-vs-jpa-entity, architecture-rules-enforcement]
---

## Short answer

Layered architecture splits an application into layers by technical responsibility — usually controller (presentation), service (business), repository (persistence) — and each layer only calls the one directly below. A "closed layer" means requests must pass through it, no skipping (controllers don't call repositories directly). Don't return JPA entities from an API: it ties the API contract to the DB schema, easily leaks sensitive data, and causes lazy-loading errors and JSON cycles.

## Deep dive

### Problems with returning entities
- **Coupling**: renaming a column or splitting a table breaks clients.
- **Data leaks**: `passwordHash`, `internalNote` end up in JSON; conversely, binding entities from requests allows mass assignment (a client sends `"role":"ADMIN"`).
- **Lazy loading**: serialization calls getters of `LAZY` relations → `LazyInitializationException`, or with Open Session in View, hidden N+1 queries.
- **Cycles**: a bidirectional `Order` ↔ `OrderItem` relation makes Jackson recurse forever.

```java
public record OrderResponse(String id, String status, BigDecimal total, List<ItemDto> items) {
    static OrderResponse from(Order o) { ... }   // explicit mapping, or MapStruct
}
```
Set `spring.jpa.open-in-view=false` so lazy issues show up early instead of becoming N+1 in production.

### Package-by-layer vs package-by-feature
Package-by-layer (`controller/`, `service/`, `repository/`) is easy to grasp, but one feature is scattered everywhere and everything must be `public`. Package-by-feature (`order/`, `payment/`, each with its own controller, service, repository) keeps code that changes together in one place, allows package-private classes, and is a stepping stone to extracting modules/services later. You can combine them: features at the top, layers inside.

## Tips & follow-ups

- Downside of pure layering: business depends on persistence (JPA leaks into the domain) — the motivation for hexagonal/clean.
- The "sinkhole anti-pattern": layers that only pass calls through; fine in small doses.
- Senior angle: separate request and response DTOs, and version the API independently of the schema.
- **Common misconception:** "DTOs are pointless duplication." They are a public contract with their own lifecycle, distinct from the storage model.
