---
title: "How does @EntityGraph differ from JOIN FETCH? What goes wrong when fetching several collections at once?"
level: mid
access: pro
order: 540
subtopic: queries-performance
tags: [entity-graph, join-fetch, fetching, performance]
posts: [jpa-persistence-context-va-n-plus-1, phan-trang-va-loc-dong-jpa-specification]
related: [jpa-n-plus-one-problem, jpa-fetch-type-lazy-vs-eager, spring-data-pagination-pageable]
---

## Short answer

Both tell Hibernate **"this query also loads relationship X"**, so you keep LAZY mappings and still avoid N+1. **`JOIN FETCH`** is written in JPQL and is flexible; **`@EntityGraph`** is declared on a repository method, works with derived queries too, and always produces a **`LEFT JOIN`**. The traps are in collections: fetching **two `List` collections** throws `MultipleBagFetchException`, and fetching a collection with **pagination** makes Hibernate cut the page in memory.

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

## Summary

- `@EntityGraph` and `JOIN FETCH` both load relationships for one specific query.
- `@EntityGraph`: annotation, derived queries, always LEFT JOIN.
- `JOIN FETCH`: JPQL, your choice of join type.
- Don't fetch several collections in one query; don't fetch a collection with pagination.

## Follow-up questions

- **Can you filter on the alias of a fetched collection?** `join fetch o.items i where i.status = 'X'` yields entities whose collection is **missing elements**; Hibernate treats that as the real state and caches it in the persistence context, so modifying and saving afterwards easily writes wrong data. Use a DTO projection to filter.
- **Any trap with `INNER JOIN FETCH`?** Orders without any items disappear from the result.
- **`type = FETCH` vs `LOAD`?** `FETCH` (default): unlisted attributes are treated as LAZY; `LOAD`: unlisted attributes follow the mapping.
- **Trap:** "Changing `List` to `Set` fixes `MultipleBagFetchException`." The error goes away but rows multiply, which is slower than N+1.
