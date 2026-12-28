---
title: "What is a JPA Specification, how does it differ from query methods, and how do you use it for dynamic filters?"
level: mid
access: pro
order: 460
subtopic: spring-data-queries
tier: extended
tags: [jpa, specification, spring-data, filtering]
posts: [phan-trang-va-loc-dong-jpa-specification, gio-hang-va-dat-hang-spring]
related: [spring-data-pagination-pageable, slow-search-pagination-large-table, jpa-lazyinitializationexception-osiv]
quiz:
  question: "A product search screen has 5 optional filters that users toggle freely. Which way of declaring the query fits best?"
  options:
    - "One `findBy...` query method per filter combination"
    - "One `Specification` per condition, `null` when unused, combined with `and`"
    - "One `@Query` JPQL built by concatenating conditions from input"
    - "One derived query with all 5 conditions, passing `null` to skip"
  answer: 1
  why: "`Specification` combines conditions at runtime, and `null` means skip. Query methods need 2^5 methods, concatenating JPQL invites injection, and a derived query treats `null` as `IS NULL`, not skip."
  wrong:
    - "5 optional filters give `2^5 = 32` combinations; one more filter doubles the number of methods."
    - "`@Query` is a fixed compile-time string and cannot vary with input; concatenating JPQL by hand invites injection."
    - "A derived query treats a `null` argument as an `IS NULL` condition, not as skip, so results are almost always empty."
---

## Short answer

A query method is built from its name and fits fixed conditions. A `Specification` is one condition written on its own and combined at runtime with `and`/`or`, which fits optional filters.

```mermaid
flowchart TD
  F["form: price, brand, tag"] --> S["one Specification<br/>per filter"]
  S --> N{"Left empty?"}
  N -->|"yes"| X["return null: skip it"]
  N -->|"no"| W["combine with and, or"]
```

**3 points to say:**

1. Return `null` to skip a condition.
2. OR inside a group, AND between groups.
3. Filter on child tables with `EXISTS`, not a join.

## 1. Five optional filters would need 32 query methods

A product search page has five filters and any of them can be left empty, which makes 2^5 = 32 combinations. Nobody wants to write a `findBy...` for each, and a sixth filter makes it 64. With `Specification` each filter is one function, and the repository also extends `JpaSpecificationExecutor`:

```java
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable);
```

If the user picks no brand, the lambda returns `null` and the SQL has no brand condition. For a query whose conditions never change, a query method is still the better choice because it is shorter.

## 2. OR inside a group, AND between groups

The user ticks two price ranges and two brands. The correct `WHERE` is:

```sql
(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')
```

Join everything with AND and no product matches, because one price can't be in both ranges. Join everything with OR and other brands get in too.

## 3. Joining `tags` repeats products

A product that matches three tags comes back as three rows after the join. The page shows duplicates and the total is wrong. An `EXISTS` subquery only asks whether a matching tag exists, so each product stays one row. `distinct` removes the duplicates, but the DB still has to produce them first.

## Follow-up questions

- **How do you avoid typos in field names?** Use the metamodel (`Product_.price`); a typo becomes a compile error.
- **Alternatives to Specification?** Querydsl, jOOQ.
- **Trap:** Passing `null` to `findByBrand` doesn't skip the condition. It becomes `brand IS NULL`, so the result is almost always empty.
