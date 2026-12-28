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

N+1 is one query that fetches N records, followed by one more query per record to read a relation. 100 orders from 100 customers become 101 SQL statements. Fix it by fetching in bulk.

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

## 1. Spotting N+1 in the SQL log

Turn on the `org.hibernate.SQL` log and open the order list. The first statement reads the order table, then comes a long run of identical customer SELECTs that differ only in the id. The code behind it looks harmless:

```java
List<Order> orders = orderRepo.findAll();         // 1 query
orders.forEach(o -> o.getCustomer().getName());   // +N queries
```

If each round trip takes 2 ms, 100 of them already cost 200 ms. A dev machine with 5 orders in the table gives no hint of it.

## 2. Fix N+1 with `JOIN FETCH` or `@BatchSize`

For a to-one relation like `customer`, reach for `JOIN FETCH` first:

```java
@Query("select o from Order o join fetch o.customer")
List<Order> findAllWithCustomer();   // 1 query
```

`@EntityGraph` gives a similar result without writing JPQL. When several collections are needed, joining them all multiplies the rows, so use `@BatchSize(size = 50)`: Hibernate packs 50 ids into one `IN (...)` statement, and 100 orders cost 2 extra statements per collection.

For a read-only page, query straight into a DTO. For paging together with a collection, fetch the page's ids first and the details after.

## 3. Switching to EAGER does not remove N+1

`findAll()` runs as JPQL, and EAGER does not rewrite that into a JOIN. Hibernate still reads the order table first, then SELECTs each customer during loading rather than waiting for the loop. It is worse than before, since pages that never show a customer name now run those statements too.

## Follow-up questions

- **How do you keep N+1 from coming back?** Write tests that count SQL statements on important endpoints.
- **Does N+1 happen outside the ORM?** Yes, HTTP or Redis calls inside a loop do the same, and batching fixes those too.
- **Trap:** Blaming LAZY for all of it is a misdiagnosis: people switch to EAGER and the statement count stays the same.
