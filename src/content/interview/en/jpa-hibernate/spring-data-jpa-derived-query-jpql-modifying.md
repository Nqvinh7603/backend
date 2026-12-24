---
title: "When do you use derived queries, @Query/JPQL and @Modifying in Spring Data JPA?"
level: mid
access: pro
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
  wrong:
    - "A bulk update is SQL sent straight to the DB; entities already in the persistence context are not touched."
    - "Nothing blocks it: the update runs and changes the row in the DB; only the in-memory `p` is stale."
    - "`@Version` does not make the entity refresh itself; a bulk update even skips the version increment."
---

## Short answer

A **derived query** builds the query from the method name (`findByEmailAndStatus`) and fits simple conditions. Joins or complex conditions use **`@Query`** with **JPQL**. **`@Modifying`** is required for UPDATE/DELETE and **skips the persistence context**.

```mermaid
flowchart TD
  Q{"What kind of query?"} -->|"simple condition"| D["derived query"]
  Q -->|"join, OR, aggregate"| J["@Query JPQL"]
  Q -->|"bulk UPDATE, DELETE"| M["@Query + @Modifying"]
```

**3 points to say:**

1. JPQL talks about entities and fields, not tables and columns.
2. A bulk update ignores entities already in memory.
3. Always bind parameters; never concatenate strings.

## 1. How is JPQL different from SQL?

Like ordering by the dish names on the menu (entities, fields) instead of the shelf names in the kitchen (tables, columns).

```java
@Query("select o from Order o where o.customer.id = :id")
List<Order> findByCustomer(Long id);
```

Use `nativeQuery = true` only when you need a database-specific feature (such as `ON CONFLICT`).

## 2. How do you write a bulk update?

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from")
int changeStatus(Status from, Status to);   // returns the number of rows changed
```

It must run inside `@Transactional`.

## 3. What side effects does a bulk update have?

- Loaded entities keep **old values**, hence `clearAutomatically`.
- No `@Version` increment, no `@PreUpdate`, no cascade.
- `deleteByStatus` (a derived delete) is not bulk: it loads and deletes entities one by one.

## Follow-up questions

- **Dynamic filters with many conditions?** `Specification` or Querydsl instead of dozens of `findBy…` methods.
- **JPQL or native?** Prefer JPQL: a wrong field name stops the app from starting, so you find it early.
- **Trap:** "An ORM makes you immune to SQL injection." Only if you always bind parameters and never concatenate.
