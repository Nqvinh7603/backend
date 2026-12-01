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
---

## Short answer

Both tell Hibernate **"this query loads relation X too"**, keeping the mapping LAZY while avoiding N+1. **`JOIN FETCH`** is written in JPQL; **`@EntityGraph`** is an annotation on a repository method, works with derived queries and always emits a **`LEFT JOIN`**.

```mermaid
flowchart TD
  F{"What do you fetch?"} -->|"to-one or 1 collection"| A["JOIN FETCH<br/>or @EntityGraph"]
  F -->|"2 List collections"| B["MultipleBagFetchException<br/>1 collection per query"]
  F -->|"collection + paging"| P["pages cut in RAM<br/>page ids first"]
```

**3 points to say:**

1. **`@EntityGraph`**: annotation, works with derived queries and `findById`, always LEFT JOIN; **`JOIN FETCH`**: JPQL, you choose INNER or LEFT.
2. **Two `List` collections** throw `MultipleBagFetchException`; switching to `Set` removes the error but creates a **Cartesian product**.
3. Fetching a collection **with pagination**: Hibernate loads everything and pages in RAM (HHH90003004); **page over ids first**, then fetch.

## 1. How do you write the two ways?

```java
@EntityGraph(attributePaths = {"customer", "items"})
List<Order> findByStatus(Status status);                    // derived query + LEFT JOIN

@Query("select o from Order o join fetch o.customer where o.createdAt >= :from")
List<Order> findRecentWithCustomer(Instant from);           // explicit JPQL
```

Nested levels: `attributePaths = {"items", "items.product"}`.

## 2. Which one do you choose?

| Criterion | `@EntityGraph` | `JOIN FETCH` |
|---|---|---|
| Where it's written | Annotation on the method | Inside the JPQL |
| Works with derived queries, `findById` | Yes | No |
| Join type | Always LEFT | Your choice of INNER or LEFT |
| Fits | Fetch plans that vary by use case | Queries that already have complex conditions |

## 3. What's wrong with fetching several collections?

- **Two `List`s (bags)**: `MultipleBagFetchException`; Hibernate can't tell which rows are duplicates.
- **Switching to `Set` makes the error go away**: it runs but produces a **Cartesian product**. 1 order × 50 items × 20 payments = 1,000 rows returned for one order.
- **The right way**: fetch one collection per query (they share a persistence context, so the results merge), or use `@BatchSize`/`default_batch_fetch_size` for the remaining collections.

## 4. What about fetching a collection with pagination?

Hibernate can't apply `LIMIT` to joined rows, so it **loads everything**, cuts the page in RAM and logs warning HHH90003004. On a large table this is how you blow the heap. Do it in two steps:

```java
Page<Long> ids = repo.findIdsByStatus(status, pageable);          // paginate over ids only
List<Order> orders = repo.findWithItemsByIdIn(ids.getContent());  // @EntityGraph("items")
```

You can set `hibernate.query.fail_on_pagination_over_collection_fetch=true` to turn the warning into an exception already in tests.

## Follow-up questions

- **Can you filter on the alias of a fetched collection?** `join fetch o.items i where i.status = 'X'` yields entities whose collection is **missing elements**; Hibernate treats that as the real state and caches it in the persistence context, so modifying and saving afterwards easily writes wrong data. Use a DTO projection to filter.
- **Any trap with `INNER JOIN FETCH`?** Orders without any items disappear from the result.
- **`type = FETCH` vs `LOAD`?** `FETCH` (default): unlisted attributes are treated as LAZY; `LOAD`: unlisted attributes follow the mapping.
- **Trap:** "Changing `List` to `Set` fixes `MultipleBagFetchException`." The error goes away but rows multiply, which is slower than N+1.
