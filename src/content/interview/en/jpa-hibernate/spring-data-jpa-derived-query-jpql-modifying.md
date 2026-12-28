---
title: "When do you use derived queries, @Query/JPQL and @Modifying in Spring Data JPA?"
level: mid
access: pro
order: 440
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

For simple conditions let the method name build the query; for complex ones write JPQL in `@Query`. Bulk UPDATE and DELETE also need `@Modifying`, and they skip the persistence context.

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

## 1. When the method name gets too long, switch to JPQL

`findByEmailAndStatus(email, status)` explains itself, and Spring Data writes the `where` for you. Add a few more conditions and a sort, and the name becomes harder to read than the query, so write `@Query` instead. JPQL uses your Java entities and fields rather than table and column names:

```java
@Query("select o from Order o where o.customer.id = :id")
List<Order> findByCustomer(Long id);
```

Turn on `nativeQuery = true` only for something that one database has, such as PostgreSQL's full-text operator `@@`.

## 2. Changing 5,000 orders with one UPDATE

Load 5,000 orders and call `setStatus` on each, and Hibernate sends 5,000 UPDATE statements. `@Modifying` does the same job with one:

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from")
int changeStatus(Status from, Status to);   // returns the number of rows changed
```

Called outside a transaction it throws `TransactionRequiredException`, so the service method needs `@Transactional`.

## 3. Objects already loaded keep the old status

If you loaded order 42 earlier, it still reports the old status, because the UPDATE went straight to the DB. `clearAutomatically` empties the persistence context after the statement, so the next read comes from the DB. `flushAutomatically` writes pending changes first; without it they would be lost in the clear. For the same reason `@Version` doesn't increase, and `@PreUpdate` and cascades don't run.

`deleteByStatus`, built from its name, does the opposite: it loads the entities and deletes them one by one, which is slow with many rows.

## Follow-up questions

- **Dynamic filters with many conditions?** `Specification` or Querydsl instead of dozens of `findBy…` methods.
- **JPQL or native?** Prefer JPQL: a wrong field name stops the app from starting, so you find it early.
- **Trap:** You can still get SQL injection with an ORM if you concatenate user input into the query. Bound through `:id`, the value is never read as a command.
