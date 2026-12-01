---
title: "What is layered architecture? Package by layer or by feature?"
level: junior
access: free
order: 610
subtopic: architecture
tags: [architecture, layered, dto]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [hexagonal-ports-and-adapters, domain-model-vs-jpa-entity, architecture-rules-enforcement]
quiz:
  question: "A controller returns the JPA entity `User` (with `passwordHash` and lazy relations) straight as JSON. What fix does the page recommend?"
  options:
    - "Return a dedicated response DTO, mapped explicitly from the entity"
    - "Enable open-in-view so lazy loading works during serialization"
    - "Let the controller call the repository directly to drop a layer"
    - "Make every relation `EAGER` so the JSON always has full data"
  answer: 0
  why: "At the controller boundary, data in and out is a DTO, not a JPA entity, so sensitive fields and lazy loading do not leak. Open-in-view only hides the problem and holds a DB connection per request; the page says to turn it off."
---

## Short answer

**Layered architecture** splits the app by technical responsibility: **controller → service → repository**, and **each layer calls only the one right below**. At the controller boundary, data in and out is a **DTO**, not a JPA entity.

```mermaid
flowchart TD
  R["HTTP request"] -->|"Request DTO"| C["Controller"]
  C --> S["Service: business logic"]
  S --> P["Repository"]
  P --> DB["Database"]
  C -->|"Response DTO"| O["HTTP response"]
```

**3 points to say:**

1. **Controller → service → repository**; layers are **closed**, no skipping (a controller never calls a repository directly).
2. At the controller boundary use **separate DTOs for request and response**, never return JPA entities.
3. **Turn off open-in-view**; prefer **package-by-feature** over package-by-layer.

## 1. What does a DTO look like?

```java
public record OrderResponse(String id, String status, BigDecimal total, List<ItemDto> items) {
    static OrderResponse from(Order o) { ... }   // explicit mapping, or MapStruct
}
```

Set **`spring.jpa.open-in-view=false`** so lazy errors show up early instead of becoming N+1s in production.

## 2. Package-by-layer or package-by-feature?

| Criterion | Package-by-layer | Package-by-feature |
|---|---|---|
| Structure | `controller/`, `service/`, `repository/` | `order/`, `payment/`, each with all three layers |
| One feature lives | spread across packages | in one place |
| Visibility | everything must be `public` | package-private classes possible |
| Extracting modules later | hard | a natural stepping stone |

You can combine them: **split by feature at the top, by layer inside**.

## Follow-up questions

- **The downside of pure layering?** The business layer depends on persistence (JPA leaks into the domain); that's what motivates hexagonal/clean.
- **What is the sinkhole anti-pattern?** Layers that only pass calls through without doing anything; acceptable in small doses.
- **How does API versioning relate?** DTOs let the API be versioned independently of the DB schema.
- **Trap:** "DTOs are pointless duplication." They're a public contract with their own lifecycle, separate from the storage model.
