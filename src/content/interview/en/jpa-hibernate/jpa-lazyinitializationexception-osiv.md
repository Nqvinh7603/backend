---
title: "When does LazyInitializationException occur? What is open-session-in-view and why turn it off?"
level: mid
access: free
order: 130
tags: [lazy-loading, osiv, spring-boot]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2, loi-thuong-gap-spring-boot-va-cach-debug]
related: [jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, jpa-entity-vs-dto-api-response]
---

## Short answer

`LazyInitializationException` happens when code touches an unloaded LAZY relationship after the persistence context has closed — typically in a controller or while Jackson serialises after the service's `@Transactional` method returned. Open-session-in-view (OSIV) keeps the `EntityManager` open for the whole request until rendering finishes, so the error "disappears", at the cost of hidden N+1 queries and long-held connections. Spring Boot enables OSIV by default (with a warning); turn it off with `spring.jpa.open-in-view=false`.

## Deep dive

The right fix is loading everything you need inside the transaction, per use case:

- `JOIN FETCH` or `@EntityGraph` for queries that need the relationship.
- Querying straight into DTOs/projections.
- Mapping entities to DTOs in the service (inside the transaction).
- `@BatchSize`/`default_batch_fetch_size` when iterating collections of many parents.

Wrong fixes: switching to EAGER (N+1 everywhere), `hibernate.enable_lazy_load_no_trans=true` (each lazy load opens a new session and connection outside any transaction), or sprinkling `Hibernate.initialize` calls.

Why OSIV hurts:

- Lazy queries run in views/serialisers, outside the service's control, turning into N+1 nobody notices.
- A connection may be held for the whole request, including slow external calls or rendering, draining the pool (HikariCP defaults to 10) under load.
- Lazy loads outside a transaction run in autocommit mode, inconsistent with data read earlier.

## Tips & follow-ups

- Follow-up: how do you turn OSIV off in a legacy project? Add query-count logging/tests, fix failing endpoints one by one, then switch it off.
- Senior angle: treat the service layer as the transaction boundary; what leaves the service must be a fully populated DTO.
- **Common misconception:** enabling OSIV "fixes" LazyInitializationException. It just turns it into a performance problem.
