---
title: "What is the N+1 query problem, and how do you detect and fix it?"
level: mid
access: pro
order: 520
subtopic: queries-performance
tags: [n-plus-one, performance, fetching]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-fetch-type-lazy-vs-eager, jpa-entitygraph-vs-join-fetch, jpa-lazyinitializationexception-osiv, jpa-entity-vs-dto-api-response]
quiz:
  question: "`findAll()` loads 100 `Order`s, then a loop calls `order.getCustomer().getName()` (LAZY). What changes if `customer` becomes EAGER?"
  options:
    - "No more N+1; everything goes into one JOIN"
    - "No more N+1; Hibernate batches it into one `IN` query"
    - "Still N+1: an extra query per customer runs, just earlier"
    - "An error, because `@ManyToOne` cannot be EAGER"
  answer: 2
  why: "EAGER does not turn `findAll()` into a JOIN; Hibernate still runs an extra query per customer, just at load time. Fix it with `JOIN FETCH`, `@EntityGraph`, or `@BatchSize`."
  wrong:
    - "EAGER does not rewrite the SQL of `findAll()`; the query still reads orders only, and customers are loaded by separate statements."
    - "Batching into an `IN` query is what `@BatchSize` does, and you must turn it on. EAGER does not do it."
    - "`@ManyToOne` can be EAGER; it is in fact its default."
---

## Short answer

**N+1** is when 1 query fetches N records, then reading each record's relation fires **N more queries**: 100 orders become 101 SQL statements. Fix it by **fetching everything in one go**.

```mermaid
flowchart TD
  A["1 query: 100 orders"] --> B["loop calls<br/>order.getCustomer"]
  B --> C["100 extra SELECTs"]
  C --> J["fix: JOIN FETCH<br/>1 statement"]
```

**3 points to say:**

1. Detect it with SQL logs or query-count tests.
2. Fix it with `JOIN FETCH`, `@EntityGraph` or `@BatchSize`.
3. Switching to EAGER does not remove N+1.

## 1. What does N+1 look like?

Like buying 100 groceries with one trip per item instead of one trip with a list.

```java
List<Order> orders = orderRepo.findAll();         // 1 query
orders.forEach(o -> o.getCustomer().getName());   // +N queries
```

Each query takes a few ms; together they add hundreds of ms to one request.

## 2. How do you fix it?

| Fix | When |
|---|---|
| `JOIN FETCH` / `@EntityGraph` | a to-one relation or one collection → 1 statement |
| `@BatchSize(size = 50)` | several collections → 1 + N/50 `IN (...)` statements |
| Projection DTO | read-only screens |
| Two steps | paging: fetch ids first, then load |

```java
@Query("select o from Order o join fetch o.customer")
List<Order> findAllWithCustomer();   // 1 query
```

## 3. Does switching to EAGER fix it?

No. With JPQL, EAGER still runs one extra query per row, just earlier, and it applies to every query.

## Follow-up questions

- **How do you detect it?** Log `org.hibernate.SQL`, write query-count tests, look for repeated statements in APM.
- **Does N+1 happen outside the ORM?** Yes: HTTP or Redis calls in a loop; the fix is still batching.
- **Trap:** "N+1 only comes from LAZY." EAGER causes N+1 too.
