---
title: "What is a JPA Specification, how does it differ from query methods, and how do you use it for dynamic filters?"
level: mid
access: pro
order: 440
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

A **query method** (`findByStatusAndPriceBetween`) is built from the method name and fits fixed queries. A **`Specification`** is a piece of a condition **combined at runtime** with `and`/`or`, made for screens with many optional filters.

```mermaid
flowchart TD
  F["form: price, brand, tag"] --> S["one Specification<br/>per filter"]
  S --> N{"Left empty?"}
  N -->|"yes"| X["return null: skip it"]
  N -->|"no"| W["combine with and, or"]
```

**3 points to say:**

1. Dynamic filters use `Specification`; return `null` to skip one.
2. OR inside a group, AND between groups.
3. Filter on child tables with `EXISTS`, not a join.

## 1. How do you write a Specification?

Like Lego bricks: each filter is one brick, and you snap together only the bricks the user picked.

```java
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable);
```

The repository must extend `JpaSpecificationExecutor`.

## 2. How do you combine AND/OR correctly?

Two price ranges and two brands mean:

```sql
(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')
```

AND everything and nothing matches; OR everything and far too much matches.

## 3. What is the trap with child tables?

Joining `tags` repeats each product once per matching tag: **duplicate rows on the page, wrong totals**. Use an `EXISTS` subquery, which never multiplies rows; `distinct` only hides the symptom.

## Follow-up questions

- **How do you avoid typos in field names?** Use the metamodel (`Product_.price`); a typo becomes a compile error.
- **Alternatives to Specification?** Querydsl, jOOQ.
- **Trap:** "Passing `null` to a derived query skips that condition." It becomes `IS NULL`, not a skip.
