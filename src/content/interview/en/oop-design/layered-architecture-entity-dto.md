---
title: "What is layered architecture? Package by layer or by feature?"
level: junior
access: pro
order: 710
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
  wrong:
    - "Open-in-view only hides the lazy error and holds a DB connection for the whole request; `passwordHash` still leaks into the JSON."
    - "Dropping a layer does not change what is returned: the JSON is still the entity with `passwordHash` and lazy relations."
    - "`EAGER` loads extra data on every query and invites N+1, while `passwordHash` still leaks."
---

## Short answer

**Layered architecture** splits an app into layers: **controller → service → repository**, each calling only the layer right below. At the controller, data in and out is a **DTO**, not a JPA entity.

```mermaid
flowchart TD
  R["HTTP request"] -->|"Request DTO"| C["Controller"]
  C --> S["Service: business logic"]
  S --> P["Repository"]
  P --> DB["Database"]
  C -->|"Response DTO"| O["HTTP response"]
```

**3 points to say:**

1. Controllers don't call repositories directly.
2. APIs return DTOs, not entities.
3. Prefer packages by feature.

## 1. Why not return the entity directly?

Like showing a guest around the house and opening the safe too: they only needed the living room.
- Sensitive fields leak (`passwordHash`).
- Lazy relations fire hidden queries while converting to JSON, or throw `LazyInitializationException`.
- Changing a DB table breaks the API.

```java
public record UserResponse(String id, String name) {
    static UserResponse from(User u) { return new UserResponse(u.id(), u.name()); }
}
```

Set **`spring.jpa.open-in-view=false`** so lazy-loading mistakes show early instead of silently running extra queries.

## 2. Package by layer or by feature?

| Criterion | By layer | By feature |
|---|---|---|
| Structure | `controller/`, `service/`, `repository/` | `order/`, `payment/`, each with all three |
| One feature lives in | scattered everywhere | one place |
| Hiding internals | everything must be `public` | package-private works |
| Splitting modules later | hard | easy |

You can combine them: by feature outside, by layer inside.

## Follow-up questions

- **Weakness of pure layering?** Business logic depends on the storage layer; that's why hexagonal exists.
- **Are pass-through layers a problem?** A few are fine; many mean you should merge.
- **Trap:** "DTOs are pointless duplication." A DTO is the API contract with its own lifecycle, separate from the DB table.
