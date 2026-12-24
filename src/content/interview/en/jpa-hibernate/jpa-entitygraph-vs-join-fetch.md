---
title: "How does @EntityGraph differ from JOIN FETCH? What goes wrong when fetching several collections at once?"
level: mid
access: pro
order: 540
subtopic: queries-performance
tags: [entity-graph, join-fetch, fetching, performance]
posts: [jpa-persistence-context-va-n-plus-1, phan-trang-va-loc-dong-jpa-specification]
related: [jpa-n-plus-one-problem, jpa-fetch-type-lazy-vs-eager, spring-data-pagination-pageable]
quiz:
  question: "A query `JOIN FETCH`es the `items` collection and takes a `Pageable` of size 20. What does Hibernate do?"
  options:
    - "Adds `LIMIT 20` to the JOIN and returns exactly 20 orders"
    - "Loads everything and pages in RAM, logging warning HHH90003004"
    - "Throws `MultipleBagFetchException`"
    - "Splits it into two queries by itself: ids first, fetch after"
  answer: 1
  why: "A LIMIT on the JOIN would cut through a collection, so Hibernate drops the LIMIT, loads everything, and pages in memory. It does not split the query for you; page on ids first yourself."
  wrong:
    - "`LIMIT 20` on the JOIN counts item rows and would cut an order in half; so Hibernate leaves `LIMIT` out of the SQL."
    - "`MultipleBagFetchException` comes from fetching two `List` collections at once. Here there is only one."
    - "Hibernate does not split the query for you; paging the ids first and fetching after is something you write yourself."
---

## Short answer

Both tell Hibernate **"load relation X with this query"** to avoid N+1. **`JOIN FETCH`** is written inside the JPQL; **`@EntityGraph`** is an annotation on a repository method and also works with derived queries.

```mermaid
flowchart TD
  F{"What to load?"} -->|"1 relation"| A["JOIN FETCH<br/>or @EntityGraph"]
  F -->|"2 List collections"| B["MultipleBag error<br/>1 collection per query"]
  F -->|"collection + paging"| P["paged in RAM<br/>fetch ids first"]
```

**3 points to say:**

1. Load only one collection per query.
2. Collection plus paging: page the ids first.
3. `@EntityGraph` always uses a LEFT JOIN.

## 1. How do you write each one?

Like telling whoever goes shopping "pick up the vegetables too" for this one trip (a fetch plan per call) instead of making several trips.

```java
@EntityGraph(attributePaths = {"customer", "items"})
List<Order> findByStatus(Status status);

@Query("select o from Order o join fetch o.customer where o.createdAt >= :from")
List<Order> findRecent(Instant from);
```

## 2. What goes wrong when fetching several collections?

- Two `List`s at once: `MultipleBagFetchException`.
- Switching to `Set` to silence it: rows multiply (1 order × 50 lines × 20 payments = 1,000 rows).
- The right way: one collection per query, or `@BatchSize` for the others.

## 3. What happens with collection fetch plus paging?

Hibernate cannot `LIMIT` joined rows, so it **loads everything and pages in RAM** (warning HHH90003004). Do it in two steps:

```java
Page<Long> ids = repo.findIdsByStatus(status, pageable);           // page over ids
List<Order> orders = repo.findWithItemsByIdIn(ids.getContent());   // then load items
```

## Follow-up questions

- **Can you filter on a fetched collection?** Better not: the entity gets a partial collection, and saving it later goes wrong; filter with a DTO.
- **What is the `INNER JOIN FETCH` trap?** Orders with no lines vanish from the result.
- **Trap:** "Switching `List` to `Set` fixes it." The error goes away but rows multiply, sometimes slower than N+1.
