---
title: "When do you use derived queries, @Query/JPQL and @Modifying in Spring Data JPA?"
level: mid
access: free
order: 120
tags: [spring-data-jpa, jpql, query]
posts: [orm-va-jpa-phan-2, orm-va-jpa]
related: [jpa-dirty-checking-flush-commit, jpa-entity-vs-dto-api-response]
---

## Short answer

Derived queries generate the query from the method name (`findByEmailAndStatus`) and suit simple conditions. Once a name grows past 2–3 conditions, or you need joins, complex `OR`s, aggregates or projections, switch to `@Query` with JPQL (queries over entities and Java fields) or native SQL. `@Modifying` is required for `@Query` UPDATE/DELETE and has a side effect: it bypasses the persistence context.

## Deep dive

JPQL differs from SQL: it's written against entity and field names (`select o from Order o where o.customer.id = :id`), is polymorphic and gets translated into the database dialect. It can't use database-specific features (advanced window functions, `ON CONFLICT`, JSON operators) — use `nativeQuery = true` then.

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from and o.createdAt < :before")
int expire(Status from, Status to, Instant before);
```

Bulk update side effects:

- It goes straight to the database; managed entities keep stale values → use `clearAutomatically`.
- Unflushed changes can be lost on clear → `flushAutomatically`.
- No `@Version` increment (unless you `set o.version = o.version + 1`), no lifecycle callbacks/`@PreUpdate`, no cascades, no per-entity second-level cache update.
- It must run inside a transaction (`@Transactional`).

SQL injection: bound parameters (`:status`, `?1`) in Hibernate are safe because they use `PreparedStatement`. You're still vulnerable if you concatenate strings into JPQL/native SQL (`"... where name = '" + name + "'"`) or take sort column names from requests without a whitelist.

## Tips & follow-ups

- Senior angle: for dynamic multi-filter search use `Specification`/Criteria or Querydsl instead of dozens of `findBy…` methods.
- Follow-up: what's wrong with paginating a collection `JOIN FETCH`? Hibernate paginates in memory (warning HHH90003004).
- **Common misconception:** using an ORM makes you immune to SQL injection. Only if you always bind parameters.
