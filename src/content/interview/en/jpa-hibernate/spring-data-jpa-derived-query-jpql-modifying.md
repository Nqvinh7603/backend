---
title: "When do you use derived queries, @Query/JPQL and @Modifying in Spring Data JPA?"
level: mid
access: free
order: 430
subtopic: spring-data-queries
tags: [spring-data-jpa, jpql, query]
posts: [orm-va-jpa-phan-2, orm-va-jpa]
related: [jpa-dirty-checking-flush-commit, jpa-entity-vs-dto-api-response]
quiz:
  question: "In a transaction you load `Product p`, then run an `@Modifying` `update Product set price = 0`. What does `p.getPrice()` return?"
  options:
    - "0, because a bulk update refreshes managed entities"
    - "An error, because `p` is managed so the bulk update is blocked"
    - "The old price: a bulk update bypasses the persistence context"
    - "0, but only if the entity has `@Version`"
  answer: 2
  why: "A bulk update sends SQL straight to the DB without touching entities in the context, so `p` keeps the old value. Use `clearAutomatically = true` or reload when you need the new value."
---

## Short answer

A **derived query** is generated from the method name (`findByEmailAndStatus`) and fits simple conditions; for joins, complex `OR`s, aggregates or projections use **`@Query`** with **JPQL** or native SQL. **`@Modifying`** is required for UPDATE/DELETE and **bypasses the persistence context**.

```mermaid
flowchart TD
  Q{"What kind of query?"} -->|"simple conditions"| D["derived query<br/>findByEmailAndStatus"]
  Q -->|"join, OR, aggregate"| J["@Query JPQL"]
  Q -->|"DB-specific feature"| N["@Query native"]
  Q -->|"bulk UPDATE, DELETE"| M["@Query + @Modifying<br/>bypasses context"]
```

**3 points to say:**

1. **JPQL** queries **entities and Java fields**, not tables and columns; use native only for DB-specific features.
2. A bulk update **bypasses the context**: entities keep stale values (use **`clearAutomatically`**), `@Version` isn't bumped, `@PreUpdate` doesn't run.
3. **Always bind parameters** (`:status`, `?1`) and **whitelist sort columns**; concatenating into JPQL is still SQL injection.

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

## Follow-up questions

- **Dynamic filters with many conditions?** `Specification`/Criteria or Querydsl, instead of dozens of `findBy…` methods.
- **Pagination with a collection `JOIN FETCH`?** Hibernate paginates in memory (warning HHH90003004).
- **Is a derived delete (`deleteByStatus`) a bulk delete?** No: it loads each entity and deletes them one by one; for one statement use `@Modifying @Query`.
- **JPQL or native query?** Prefer JPQL: Spring Data builds JPQL `@Query` strings at startup, so a wrong field name stops the app from starting (fail fast). Native queries only fail at runtime and tie you to one DB; use them for DB-specific features or when measurements show they're faster.
- **Trap:** "Using an ORM makes you immune to SQL injection." Only if you always bind parameters.
