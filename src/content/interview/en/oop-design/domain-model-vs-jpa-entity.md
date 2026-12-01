---
title: "Is it worth separating the domain model from JPA entities?"
level: senior
access: pro
order: 730
subtopic: architecture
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
---

## Short answer

**It depends on domain complexity, and you must name the criteria.** **Splitting** the domain object from the JPA entity keeps the domain clean but costs **mapping**; for **most CRUD services**, **sharing the JPA entity with discipline** is more pragmatic.

```mermaid
flowchart TD
  S["Shared"] --> E1["JPA entity<br/>also holds business logic"]
  T["Split"] --> D["Plain domain object"]
  D -->|"mapper"| E2["JPA entity"]
  E1 --> DB["Database"]
  E2 --> DB
```

**3 points to say:**

1. Split: no mandatory no-arg constructor, no setters, no lazy proxies, **tests without JPA**; but you write the **mapping**.
2. Splitting loses natural **dirty checking and lazy loading**, and you handle collection updates yourself.
3. If shared, **encapsulate carefully**; **Spring Data JDBC** is the middle ground.

## 1. What does sharing the JPA entity cost?

- JPA requires a **no-arg constructor** (can be `protected`), **non-`final`** fields, and careful `equals/hashCode` with proxies and late-generated ids.
- Business logic gets **pulled along by persistence details**: `@OneToMany` decides how the aggregate loads.
- **Lazy loading** turns a getter call into a hidden query.

## 2. What does separating cost?

- **Two-way mappers** for every aggregate; easy to forget mapping a new field.
- **Updates**: load the entity, map the changed domain object onto it (don't create a new entity, or JPA treats it as insert/merge), and handle added/removed collection items yourself.
- **Losing natural optimistic locking** unless you carry `version` through the domain.

## 3. Which criteria decide?

| Situation | Suggestion |
|---|---|
| CRUD, simple rules | share the JPA entity |
| Complex domain, many invariants, large team | separate, or separate gradually for the most complex aggregates |
| Non-JPA persistence (jOOQ, JDBC) | a plain domain comes naturally, with hand-written records/repositories |

## 4. Is there a middle ground?

Keep the JPA entity but **encapsulate it well**:
- no public setters;
- business methods (`order.addItem(...)`) that guard invariants;
- a `protected` constructor for JPA;
- value objects via `@Embeddable`;
- never expose entities outside the application layer.

**Spring Data JDBC** is another middle option: aggregate-oriented, no lazy loading, simpler mapping than JPA.

## Follow-up questions

- **Which bugs have you seen from sharing?** `LazyInitializationException`, or dirty checking writing unintended changes after modifying an entity for display.
- **Does clean architecture require separation?** The dependency rule only demands the domain not depend on frameworks; annotations are an acceptable trade-off for many teams.
- **Trap:** "Clean architecture requires separating JPA entities." It's a choice, not a law.
