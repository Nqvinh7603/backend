---
title: "What is the N+1 query problem, and how do you detect and fix it?"
level: mid
access: free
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
---

## Short answer

**N+1** is when 1 query loads N parent rows, then reading each row's relation fires **N more queries**: 100 orders become 101 SQL statements. The fix is to **load it all in one go**.

```mermaid
flowchart TD
  A["1 query: 100 orders"] --> B["loop calls<br/>order.getCustomer"]
  B --> C["100 more SELECTs<br/>101 in total"]
  C --> F["fix: load in bulk"]
  F --> J["JOIN FETCH, @EntityGraph<br/>1 query"]
  F --> BS["@BatchSize 50<br/>1 + N/50 queries"]
```

**3 points to say:**

1. **Detect it**: SQL logs, tests that **count queries**, APM.
2. **Fix it**: `JOIN FETCH`/`@EntityGraph`, **`@BatchSize`**, DTO projections; for pagination with a collection, **split into two steps** (ids first, then fetch).
3. **EAGER is not a fix**, it causes N+1 too; N+1 also happens outside the ORM (HTTP, Redis in a loop), and the cure is still **batching**.

## 1. What does N+1 look like?

```java
List<Order> orders = orderRepo.findAll();         // 1 query
orders.forEach(o -> o.getCustomer().getName());   // +N queries, one per order
```

Each query takes only a few ms, but 100 of them add up to **hundreds of ms** for one request.

## 2. How do you detect it?

- **SQL logging**: turn on `org.hibernate.SQL`, or Hibernate statistics (`generate_statistics`).
- **Tests that count queries**: datasource-proxy or Hypersistence Utils assert the number of SQL statements and block regressions in CI.
- **APM** (New Relic, Datadog): the same SELECT repeats within one trace.

## 3. How do you fix it?

| Approach | When to use | Note |
|---|---|---|
| `JOIN FETCH` / `@EntityGraph` | To-one relations, or one collection | Joining a collection multiplies the rows |
| `@BatchSize(size = 50)` / `default_batch_fetch_size` | Several collections, with pagination | N+1 becomes 1 + N/50 `IN (...)` queries |
| DTO projection | Read-only screens | Fewest columns, stays out of the persistence context |
| Two steps | Pagination + a collection | Load ids for the page, then `JOIN FETCH ... where id in :ids` |

```java
@Query("select o from Order o join fetch o.customer")
List<Order> findAllWithCustomer();               // 1 query
```

## 4. Does switching to EAGER fix it?

**No.** With JPQL, EAGER still produces N+1, it just runs right after the main query. Worse, it applies to **every** query on that entity and cannot be turned off.

## Follow-up questions

- **What about `JOIN FETCH` on a collection with pagination?** Hibernate loads everything and paginates in memory (it logs an "applying in memory" warning); use the two-step approach.
- **Fetching two `List` collections at once?** It throws `MultipleBagFetchException`; use a `Set`, or `@BatchSize`.
- **Does `JOIN FETCH` on a collection duplicate the parents?** Hibernate 6 removes duplicate entities automatically; older versions need `distinct`.
- **Trap:** "N+1 only comes from LAZY." EAGER causes N+1 too. And N+1 also happens outside the ORM, like HTTP/Redis calls in a loop; the cure is still batching.
