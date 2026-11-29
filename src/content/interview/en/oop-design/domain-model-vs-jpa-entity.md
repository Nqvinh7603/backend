---
title: "Is it worth separating the domain model from JPA entities?"
level: senior
access: pro
order: 630
subtopic: architecture
tags: [architecture, jpa, domain-model]
posts: [kien-truc-layered-hexagonal-clean]
related: [hexagonal-ports-and-adapters, ddd-entity-value-object-aggregate, layered-architecture-entity-dto]
---

## Short answer

**It depends on business complexity.** **Separating** (a plain Java domain object + a separate JPA entity + a mapper) gives a clean domain: no mandatory no-arg constructor, no setters, no lazy proxies, tight invariants, tests without JPA; but you pay with **mapping**, lose natural **dirty checking/lazy loading**, and handle collection updates yourself. For **most CRUD services or moderate domains**, **using the JPA entity as the domain model (with discipline)** is more pragmatic.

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

## Summary

- "It depends" must come with concrete criteria.
- Separating: a clean domain, paid for with mapping and lost JPA conveniences.
- Sharing: pragmatic, but needs careful encapsulation.
- Spring Data JDBC is a middle option.

## Follow-up questions

- **Which bugs have you seen from sharing?** `LazyInitializationException`, or dirty checking writing unintended changes after modifying an entity for display.
- **Does clean architecture require separation?** The dependency rule only demands the domain not depend on frameworks; annotations are an acceptable trade-off for many teams.
- **Trap:** "Clean architecture requires separating JPA entities." It's a choice, not a law.
