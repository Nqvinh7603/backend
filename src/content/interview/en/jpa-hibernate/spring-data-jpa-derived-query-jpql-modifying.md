---
title: "When do you use derived queries, @Query/JPQL and @Modifying in Spring Data JPA?"
level: mid
access: free
order: 430
subtopic: queries-performance
tags: [spring-data-jpa, jpql, query]
posts: [orm-va-jpa-phan-2, orm-va-jpa]
related: [jpa-dirty-checking-flush-commit, jpa-entity-vs-dto-api-response]
---

## Short answer

A **derived query** is generated from the method name (`findByEmailAndStatus`) and suits simple conditions. Once the name goes past 2–3 conditions, or you need joins, complex `OR`s, aggregates or projections, switch to **`@Query`** with **JPQL** (queries over entities and Java fields) or native SQL. **`@Modifying`** is required for `@Query` UPDATE/DELETE, and it has a side effect: it **bypasses the persistence context**.

## 1. How does JPQL differ from SQL?

- Written against **entity and field names**: `select o from Order o where o.customer.id = :id`.
- **Polymorphic**, translated to the DB's dialect.
- Can't use DB-specific features (advanced window functions, `ON CONFLICT`, JSON operators): use `nativeQuery = true` then.

## 2. How do you write a bulk update?

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from and o.createdAt < :before")
int expire(Status from, Status to, Instant before);   // returns the number of rows changed
```

It must run inside a transaction (`@Transactional`).

## 3. What side effects does a bulk update have?

- **Entities in the context keep old values**: use `clearAutomatically`.
- **Unflushed changes can be lost on clear**: use `flushAutomatically`.
- **`@Version` isn't incremented** (unless you `set o.version = o.version + 1` yourself).
- **No `@PreUpdate`**, no cascades, no per-entity second-level cache update.

## 4. Is it vulnerable to SQL injection?

- **Bound parameters** (`:status`, `?1`): safe, because Hibernate uses `PreparedStatement`.
- **String concatenation** into JPQL/native (`"... where name = '" + name + "'"`): injectable.
- **Sort column names from the request** without a whitelist: injectable too.

## Summary

- Derived queries for simple conditions.
- `@Query` JPQL for joins, aggregates, projections; native for DB-specific features.
- `@Modifying` for UPDATE/DELETE, bypassing the persistence context.
- Always bind parameters, whitelist sort columns.

## Follow-up questions

- **Dynamic filters with many conditions?** `Specification`/Criteria or Querydsl, instead of dozens of `findBy…` methods.
- **Pagination with a collection `JOIN FETCH`?** Hibernate paginates in memory (warning HHH90003004).
- **Is a derived delete (`deleteByStatus`) a bulk delete?** No: it loads each entity and deletes them one by one; for one statement use `@Modifying @Query`.
- **JPQL or native query?** Prefer JPQL: Spring Data builds JPQL `@Query` strings at startup, so a wrong field name stops the app from starting (fail fast). Native queries only fail at runtime and tie you to one DB; use them for DB-specific features or when measurements show they're faster.
- **Trap:** "Using an ORM makes you immune to SQL injection." Only if you always bind parameters.
