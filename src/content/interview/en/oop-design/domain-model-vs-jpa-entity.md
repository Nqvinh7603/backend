---
title: "Is it worth separating the domain model from JPA entities?"
level: senior
access: pro_only
order: 730
subtopic: architecture
tier: extended
tags: [architecture, jpa, domain-model]
posts: [kien-truc-layered-hexagonal-clean]
related: [hexagonal-ports-and-adapters, ddd-entity-value-object-aggregate, layered-architecture-entity-dto]
quiz:
  question: "A mostly CRUD service with few business rules. On separating the domain model from the JPA entity, what is the pragmatic choice?"
  options:
    - "Share the JPA entity but encapsulate it well, no setters everywhere"
    - "Always separate, because the domain must never know about JPA"
    - "Return JPA entities straight from the API to skip mapping"
    - "Drop JPA and hand-write SQL for every query"
  answer: 0
  why: "Separating gives a clean domain but costs mapping and loses dirty checking and lazy loading; for most CRUD services, a disciplined shared entity is more pragmatic. Always separating ignores that cost."
  wrong:
    - "Separating costs two-way mapping and loses dirty checking; a service with few rules has little to protect."
    - "That is a different matter: exposing entities leaks the schema and invites lazy-loading errors; the API still needs DTOs."
    - "Simple CRUD is exactly where JPA shines; hand-writing SQL for every query only adds work."
---

## Short answer

**It depends on business complexity.** Separating domain objects from JPA entities keeps the domain clean but **costs mapping**; for **most CRUD services**, **a shared, disciplined JPA entity** is more practical.

```mermaid
flowchart TD
  S["Shared"] --> E1["JPA entity<br/>also holds business logic"]
  T["Split"] --> D["Plain domain object"]
  D -->|"mapper"| E2["JPA entity"]
  E1 --> DB["Database"]
  E2 --> DB
```

**3 points to say:**

1. Splitting keeps the domain clean but needs mapping.
2. Splitting loses dirty checking and lazy loading.
3. When shared, encapsulate carefully.

## 1. What is the trade-off?

Like wearing your company uniform on a day out: convenient, but you carry the company's rules with you.

| | Shared entity | Split |
|---|---|---|
| Domain | tied to JPA: no-arg constructor, non-`final` fields, hidden lazy loads | plain Java, tests without JPA |
| Cost | low | a two-way mapper per aggregate |
| What you lose | cleanliness | dirty checking (auto-save on change), lazy loading |

## 2. What criteria decide?

- **CRUD, simple rules**: a shared JPA entity.
- **Complex domain, many rules, a large team**: split, perhaps starting with the most complex aggregate.
- **No JPA** (jOOQ, JDBC): a plain domain is natural.

## 3. How do you keep a shared entity clean?

- No public setters; business methods like `order.addItem(...)` keep the rules.
- The no-arg constructor is `protected` for JPA; value objects use `@Embeddable`.
- Never return entities from the API; use DTOs.

**Spring Data JDBC** is a middle path: aggregate-oriented, no lazy loading.

## Follow-up questions

- **Common bugs when sharing?** `LazyInitializationException`, or editing an entity for display and having it saved to the DB.
- **How do updates work when split?** Load the entity, map the changes into it; don't create a new entity.
- **Trap:** "Clean architecture requires separating JPA entities." It's a choice, not a law.
