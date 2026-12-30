---
title: "Pagination and dynamic filters in Spring: Pageable, Page, Slice and JPA Specifications"
description: "The product page loads the whole table to show 12 items, and a filter with three criteria takes eight methods. How to let Spring read page and size, combine filters with Specifications, put the parentheses around price ranges, and choose between Page, Slice and keyset."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-data-jpa, pagination, specification, criteria-api, spring-mvc]
---

> **Spring MVC end to end** series: [1. DispatcherServlet and views](/en/posts/spring-mvc-dispatcherservlet-va-view) · [2. Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring) · **3. Pagination and dynamic filters**

:::summary
Let the controller take a `Pageable`, cap `size`, and only sort by columns you have listed. Write each filter as one `Specification` and combine them with `allOf`; several price ranges have to be ORed inside the same piece. Use `Page` when you need page numbers, `Slice` for a "load more" button, and filter by the last key for very deep pages or export jobs.
:::

::::sheet
### Paging with OFFSET and LIMIT
Loading the whole table to show 12 products wastes RAM and bandwidth. Paging fetches one page: **`LIMIT`** is how many rows to return, **`OFFSET`** how many to skip.

- Page `n` with `size` rows per page: `OFFSET = (n - 1) × size`
- Page 3 with size 10 skips 20 rows
- Page numbers live in the query string, so links can be bookmarked
- A large OFFSET still reads every skipped row

### Pageable, Page and Slice
Declare a `Pageable` controller parameter and Spring reads `page`, `size` and `sort` from the URL. `Pageable` counts pages from 0.

| Type | SQL run | Use when |
| --- | --- | --- |
| `Page<T>` | page + `count(*)` | you need page numbers |
| `Slice<T>` | fetch `size + 1` rows | a "load more" button |
| `List<T>` | page only | you handle navigation |

### Limit size and sort columns from the URL
`size`, `sort` and filter values all come from outside. Cap `size` with `max-page-size` and only accept sort columns on an **allowlist**.

```java
Set<String> SORTABLE = Set.of("price", "name", "id");
Sort sort = Sort.by(p.getSort().stream()
    .filter(o -> SORTABLE.contains(o.getProperty()))
    .toList());
```

### Build a dynamic WHERE with Specification
Each **`Specification<T>`** is one condition in the `WHERE` clause. Return `Specification.unrestricted()` for an empty filter, because `allOf` throws on `null` since Spring Data JPA 4.

```mermaid
flowchart TD
  F["ProductFilter from the URL"] --> A["factoryIn(f)"]
  F --> B["priceInAnyRange(r)"]
  F --> C["nameContains(q)"]
  A --> M["Specification.allOf"]
  B --> M
  C --> M
  M --> R["findAll(spec, pageable)"]
```

### Parentheses around several price ranges
The price ranges must be ORed inside one Specification and only then ANDed with the brand. Otherwise you get every product over 20 million from every brand.

```sql
where p.factory in (?, ?)
  and (p.price between ? and ? or p.price >= ?)
```

### Remember
- To count from 1 in URLs, enable `one-indexed-parameters`.
- Price ranges are an enum, and unknown slugs are ignored.
- With the `Product_` metamodel, renaming a field is a compile error.
- A 1-n join needs `distinct` so products don't repeat.
### Interview points
- How do `Page` and `Slice` differ? → Page runs an extra `count(*)`, Slice fetches `size + 1` rows.
- Why use an allowlist for sort columns? → Unknown columns cause 500s or expose sensitive fields.
- What if a large OFFSET is slow? → Switch to keyset pagination.
### Common mistakes
- `@RequestParam int page` is required, so a missing `?page=` returns 400.
- Links to other pages drop the filters the user ticked.
- `LIKE '%keyword%'` can't use a B-tree index.
::::

The `/products` page loads the whole table just to show 12 products. The first fix adds `@RequestParam int page`, and old links without `?page=` return 400. The second builds filters with query methods and needs eight of them for eight combinations. Then someone types `?sort=passwordHash` and gets a 500.

## Use Pageable to read page, size and sort from the URL

**Declare a `Pageable` parameter and Spring reads the URL for you. You only have to cap `size` and filter the sort columns.**

A missing `page` means the first page, a missing `size` means 20. The repository accepts the `Pageable` and produces `LIMIT` and `OFFSET`.

| To adjust | How |
| --- | --- |
| Pages count from 0 | Turn on `spring.data.web.pageable.one-indexed-parameters=true`. `Page.getNumber()` still counts from 0, so the view adds 1 |
| `max-page-size` defaults to 2000 | Set it to 50, and `?size=100000` returns 50 rows |
| `sort` is typed by outsiders | Accept only column names on an allowed list |

Append `id` to the end of `sort`. Otherwise products with the same price can change order between two calls, and a customer sees the same item on pages 1 and 2.

## Combine dynamic filters with JPA Specification

**Each `Specification<T>` is a piece of the `WHERE` clause. Write one function per filter and combine them at run time.**

The repository also extends `JpaSpecificationExecutor<Product>` to get `findAll(spec, pageable)`.

```java
public static Specification<Product> factoryIn(Collection<String> factories) {
    if (factories == null || factories.isEmpty()) return Specification.unrestricted();  // no filter
    return (root, query, cb) -> root.get(Product_.factory).in(factories);
}
public static Specification<Product> priceInAnyRange(List<PriceRange> ranges) {  // OR inside ONE spec
    if (ranges == null || ranges.isEmpty()) return Specification.unrestricted();
    return (root, query, cb) -> cb.or(ranges.stream()
            .map(r -> r.max() == null ? cb.greaterThanOrEqualTo(root.get(Product_.price), r.min())
                                      : cb.between(root.get(Product_.price), r.min(), r.max()))
            .toArray(Predicate[]::new));
}

private static final Set<String> SORTABLE = Set.of("price", "name", "id");
static Pageable safeSort(Pageable p) {
    Sort sort = Sort.by(p.getSort().stream().filter(o -> SORTABLE.contains(o.getProperty())).toList());
    return PageRequest.of(p.getPageNumber(), p.getPageSize(), sort.and(Sort.by("id")));  // id last: stable order
}
// Specification.allOf(nameContains(f.q()), factoryIn(f.factory()), priceInAnyRange(f.priceRanges()))
// SQL: where p.factory in (?,?) and (p.price between ? and ? or p.price >= ?)
```

- For an empty filter, return `Specification.unrestricted()`. With `null`, since Spring Data JPA 4 (which comes with Spring Boot 4) `allOf` throws `IllegalArgumentException: Other specification must not be null`.
- `Product_` is generated at compile time by `hibernate-processor`, so renaming a field is a compile error. `root.get("price")` only fails when somebody uses the filter.
- A price range in the URL is a word such as `10-15-trieu` (10 to 15 million), looked up in the `PriceRange` enum and ignored if it isn't there.

## OR several price ranges inside one Specification

**Price ranges must be ORed together first and then ANDed with the brand, so collect them in one Specification.**

`priceInAnyRange` above puts parentheses around the ranges. Chaining `.and().or()` loses them and returns the wrong products, as Exercise 1 shows.

- If a condition joins a child table, add `query.distinct(true)`, or a product with three matching tags shows up three times.
- Don't fetch join a child table in a paged query. Hibernate loads everything and cuts the page in memory, leaving only the warning `HHH90003004` in the log.
- The link to page 2 must carry every ticked filter. Changing a filter goes back to page 1.

## Page, Slice and keyset pagination compared

**Use `Page` when you need page numbers, `Slice` when there is only a "load more" button, and keyset when you go deep.**

| Approach | Cost | Suits |
| --- | --- | --- |
| `Page` | One extra `count(*)`, which can be very slow on a few million rows with a complicated filter | Tables with a few tens of thousands of rows |
| `Slice` | Fetches one extra row to see whether there is more, never counts | A "load more" button |
| Keyset: `WHERE id < :lastId ORDER BY id DESC LIMIT 12` | As fast as the first page at any depth, but you can't jump straight to page 37 | An export job |

`Page` and `Slice` still use `OFFSET`, which means the database reads and throws away every row before the page. The [post on REST API design](https://steelreed.com/en/posts/thiet-ke-rest-api-nang-cao/) covers this in more detail.

## Exercises

### Exercise 1: Fix a Specification that mixes up AND and OR

An AI combines the filters like this: `Specification.where(factoryIn(f)).and(range1).or(range2)`, with the note "filters brand and both price ranges". With `factory=APPLE`, 10 to 15 million and over 20 million, the result includes a Dell laptop at 25 million. Why? Write a test that catches it, then fix it.

::::deep[Solution to Exercise 1]
That chain produces `factory IN ('APPLE') AND r1 OR r2`. AND is evaluated before OR, so every product over 20 million matches, whatever the brand.

The test needs a MacBook at 25 million and a Dell at 25 million. Filter with `factory=APPLE&price=10-15-trieu,tren-20-trieu` and expect only the MacBook. Test data with nothing but Apple products would never reveal the bug.

Fix it by collecting the ranges in one Specification with `cb.or(...)`, then `allOf(factoryIn(f), priceInAnyRange(ranges))`. Open the SQL log and check that there are parentheses around the two ranges.
::::

### Exercise 2: Choose Page, Slice or keyset for three cases

Three places need paging: (a) an admin page over 2 million orders, where the admin wants to see "page 3/1,240"; (b) a mobile app scrolling through products; (c) a nightly job exporting every order to CSV. Choose an approach for each.

::::deep[Solution to Exercise 2]
(a) `Page`, but don't count 2 million rows on every click. Cache the total for a few minutes, or ask the admin whether "more than 10,000 results" would do. It usually does.

(b) `Slice` or keyset. Keyset has the added benefit that new products inserted at the top don't make old ones appear twice.

(c) Keyset on `id`. `OFFSET` gets slower the further it goes, and if an order is deleted between two batches the job misses rows.
::::

## Useful phrases for interviews

- "I take a Pageable instead of a raw page parameter, so missing or invalid values fall back to defaults."
- "Pageable is zero-based internally; one-indexed parameters only change the URL."
- "Page costs an extra count query; Slice just fetches one more row."
- "Deep offsets get slower, so for infinite scroll I'd switch to keyset pagination."
- "Sort fields go through an allowlist before they reach the repository."
- "Each filter is a small specification, and an empty one is just unrestricted()."
- "The price ranges are OR-ed inside one specification, so the parentheses are always right."
- "The generated metamodel makes attribute names type-safe."
- "A leading wildcard rules out a B-tree index, so large catalogs need trigram or full-text search."
