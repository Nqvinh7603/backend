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

It is worth it when the business logic is complex. Splitting frees the domain from JPA, but you write mappers and lose dirty checking. For a mostly CRUD service, share the entity and encapsulate it carefully.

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

## 1. Dirty checking: handy when shared, gone when split

Inside a `@Transactional` method, the code loads an `Order`, calls `order.markPaid()` and ends without calling `save`. Hibernate still runs an `UPDATE`, because it tracks the entity and writes what changed at commit.

Once split, `Order` is a plain Java class that Hibernate doesn't track. You have to load the `OrderEntity`, copy the changes from `Order` into it and then save. Every aggregate needs a two-way mapper, and lazy relations no longer load by themselves.

In return the domain drops what JPA asks for, such as a no-arg constructor and non-`final` fields. A business test only needs `new Order(...)`.

## 2. Share for CRUD services, split for rule-heavy domains

Sharing is the sensible default: in a service with few rules, a mapper is extra work that protects almost nothing. When rules pile up and JPA's constraints start to distort the design, split the most complex aggregate first and leave the rest alone.

A project on jOOQ or JDBC already does its own mapping, so keep the domain plain from the start.

## 3. Encapsulating a shared JPA entity

- Drop public setters in favour of business methods such as `order.addItem(...)`.
- Make the no-arg constructor `protected`, for JPA only.
- Use `@Embeddable` for value objects such as `Money`.
- Return DTOs from the API, never entities.

## Follow-up questions

- **Which bugs are common when sharing?** `LazyInitializationException` when a lazy relation is read after the session closes, or an entity edited for display that gets written to the DB.
- **Is there a middle option?** Yes, Spring Data JDBC: it works by aggregate, with no lazy loading and no dirty checking.
- **Trap:** If you split every entity because clean architecture says so, a CRUD service ends up maintaining two nearly identical sets of classes.