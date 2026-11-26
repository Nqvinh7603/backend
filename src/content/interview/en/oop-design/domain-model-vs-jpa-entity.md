---
title: "Is it worth separating the domain model from JPA entities?"
level: senior
access: pro
order: 300
tags: [architecture, jpa, domain-model]
posts: [kien-truc-layered-hexagonal-clean]
related: [hexagonal-ports-and-adapters, ddd-entity-value-object-aggregate, layered-architecture-entity-dto]
---

## Short answer

It depends on business complexity. Separating them (plain-Java domain objects + separate JPA entities + mappers) gives a clean domain: no mandatory no-arg constructors, no setters, no lazy proxies, strict invariants and tests without JPA — but you pay with mapping code, lose natural dirty checking/lazy loading, and must handle collection updates yourself. For most CRUD services or moderate domains, using JPA entities as the domain model (with discipline) is more pragmatic.

## Deep dive

### Cost of sharing one model
- JPA requires a no-arg constructor (can be `protected`), non-`final` fields, and careful `equals/hashCode` with proxies and late-assigned ids.
- Business logic gets dragged along by storage details: `@OneToMany` decides how an aggregate loads.
- Lazy loading turns a getter call into a hidden query.

### Cost of separating
- Two-way mappers per aggregate; bugs when a new field isn't mapped.
- Updates: load the entity, map the changed domain object onto it (don't create a new entity, or JPA treats it as insert/merge), handle added/removed collection elements.
- You lose built-in optimistic locking unless you carry `version` through the domain.

### How to decide
| Situation | Suggestion |
|---|---|
| CRUD, simple rules | Share the JPA entity |
| Complex domain, many invariants, large team | Separate, or separate only the most complex aggregates |
| Persistence isn't JPA (jOOQ, JDBC) | A plain domain comes naturally, with hand-written records/repositories |

A middle ground: keep JPA entities but encapsulate them well — no public setters, business methods (`order.addItem(...)`) guarding invariants, `protected` constructors for JPA, value objects via `@Embeddable`, entities never exposed beyond the application layer.

## Tips & follow-ups

- An "it depends" answer must come with concrete criteria like the table above — that's what makes it senior.
- Spring Data JDBC is a middle option: aggregate-oriented, no lazy loading, simpler mapping than JPA.
- Bring a war story: a `LazyInitializationException` bug or dirty checking writing something unintended.
- **Common misconception:** "Clean architecture requires separate JPA entities." The dependency rule only says the domain shouldn't depend on frameworks; annotations are an acceptable trade-off for many teams.
