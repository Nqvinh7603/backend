---
title: "How do JPA, Hibernate, JdbcTemplate and MyBatis differ? When do you pick each?"
level: junior
access: free
order: 10
tags: [orm, jdbc, hibernate]
posts: [orm-va-jpa]
related: [jpa-persistence-context-first-level-cache, spring-data-jpa-derived-query-jpql-modifying]
---

## Short answer

JPA (Jakarta Persistence) is a specification: annotations plus interfaces like `EntityManager`. Hibernate is an implementation of JPA with many extra features. JdbcTemplate is a thin layer over JDBC: you write the SQL, it handles connections and `ResultSet` mapping. MyBatis sits in between: hand-written SQL in XML/annotations, mapped onto objects. Pick JPA for domain-style CRUD, JdbcTemplate/MyBatis when SQL is complex or you need control over every statement.

## Deep dive

| | JPA/Hibernate | JdbcTemplate | MyBatis |
|---|---|---|---|
| SQL | Generated, JPQL/Criteria | Hand-written | Hand-written, kept out of code |
| State | Persistence context, dirty checking, lazy loading | None | None (simple cache only) |
| CRUD productivity | High | Low | Medium |
| SQL control | Low, can surprise you | Full | Full |

An ORM solves the object-relational impedance mismatch: relationships, inheritance and identity between objects and tables. The price is "magic": N+1 queries, implicit flushes, `LazyInitializationException`. Many teams use both: Spring Data JPA for aggregate writes, JdbcTemplate or jOOQ for reports and heavy read queries.

A JPA entity needs a no-arg constructor (at least `protected`) because Hibernate instantiates it via reflection before populating fields, and to build lazy proxies (subclasses generated at runtime). For the same proxy reason, entity classes and methods should not be `final`.

## Tips & follow-ups

- Say it plainly: "JPA is the spec, Hibernate is the implementation"; Spring Data JPA is the repository layer on top of JPA.
- Senior angle: choose by query shape — ORM for aggregate writes, plain SQL for read models/reports (light CQRS).
- Follow-up: why does an entity need a no-arg constructor, and why avoid `final`?
- **Common misconception:** with an ORM you don't need to know SQL. The opposite: you must read the SQL Hibernate generates (`show_sql` or datasource-proxy) to use it safely.
