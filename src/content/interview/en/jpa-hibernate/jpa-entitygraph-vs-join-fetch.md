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

Both tell Hibernate to load a relation as part of this query, which avoids N+1. `JOIN FETCH` is written inside the JPQL; `@EntityGraph` is an annotation on a repository method.

```mermaid
flowchart TD
  F{"What to load?"} -->|"1 relation"| A["JOIN FETCH<br/>or @EntityGraph"]
  F -->|"2 List collections"| B["MultipleBag error<br/>1 collection per query"]
  F -->|"collection + paging"| P["paged in RAM<br/>fetch ids first"]
```

**3 points to say:**

1. Load only one collection per query.
2. Collection plus paging: page the ids first.
3. `@EntityGraph` uses a LEFT JOIN.

## 1. How to write `@EntityGraph` and `JOIN FETCH`

The order admin page needs the customer name and the items of each order. A derived method such as `findByStatus` has no JPQL to edit, so `@EntityGraph` is the shortest way. If you are already writing a `@Query`, put `join fetch` in it:

```java
@EntityGraph(attributePaths = {"customer", "items"})
List<Order> findByStatus(Status status);

@Query("select o from Order o join fetch o.customer where o.createdAt >= :from")
List<Order> findRecent(Instant from);
```

A plain `join fetch` is an INNER JOIN, so fetching `items` that way drops orders that have none. Write `left join fetch` to keep them.

## 2. Fetching two collections multiplies the rows

An order has 50 lines and 20 payments. Fetch both collections in one query and the SQL returns 50 × 20 = 1,000 rows for that single order.

If both are declared as `List`, Hibernate refuses up front with `MultipleBagFetchException`. The way out is to fetch one collection and leave the other to `@BatchSize` or a second query.

## 3. Paging with a fetched collection: get ids first

`LIMIT 20` on the JOIN would count item rows and cut an order in half. So Hibernate leaves `LIMIT` out, loads everything and cuts the page in RAM, logging warning HHH90003004. Split it into two steps yourself:

```java
Page<Long> ids = repo.findIdsByStatus(status, pageable);           // page over ids
List<Order> orders = repo.findWithItemsByIdIn(ids.getContent());   // then load items
```

The second query uses `IN`, which doesn't keep the page's order, so give it an `ORDER BY` too.

## Follow-up questions

- **Can you filter on a fetched collection?** Better not. The entity ends up with a partial collection, and saving it later can go wrong. Filter with a DTO query.
- **How do you make in-memory paging fail instead of warn?** Turn on `hibernate.query.fail_on_pagination_over_collection_fetch`.
- **Trap:** Changing `List` to `Set` gets rid of the exception, but those 1,000 rows still travel from the DB, sometimes slower than N+1 was.
