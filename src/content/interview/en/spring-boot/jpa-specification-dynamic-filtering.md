---
title: "What is a JPA Specification, how does it differ from query methods, and how do you use it for dynamic filters?"
level: mid
access: pro
order: 270
tags: [jpa, specification, spring-data, filtering]
posts: [phan-trang-va-loc-dong-jpa-specification, gio-hang-va-dat-hang-spring]
related: [spring-data-pagination-pageable, slow-search-pagination-large-table, jpa-lazyinitializationexception-osiv]
---

## Short answer

A query method (`findByStatusAndPriceBetween`) is parsed by Spring Data from the method name at startup and suits fixed queries with few conditions. `@Query` declares explicit JPQL/SQL and wins when a method has both a `findBy...` name and `@Query`. A `Specification` is a reusable condition built with the Criteria API and combined with `and`/`or` at runtime, which suits search screens with many optional filters without writing 2^n methods.

## Deep dive

```java
static Specification<Product> priceIn(List<PriceRange> ranges) {
    return (root, q, cb) -> ranges.isEmpty() ? null : cb.or(ranges.stream()
        .map(r -> cb.between(root.get("price"), r.min(), r.max()))
        .toArray(Predicate[]::new));
}
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
// repo extends JpaSpecificationExecutor<Product>
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable);
```

Correct filter logic: **OR within a group, AND between groups**. Two price ranges and two brands mean `(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')`. Common mistakes are AND-ing everything (no results), OR-ing everything (too many), or forgetting parentheses in hand-written SQL. Returning `null` from a Specification means "skip this condition".

The join trap: filtering on a child table (`root.join("tags")`) repeats each parent row once per matching child, so pages contain duplicates and the total is wrong. Fix: `query.distinct(true)`, or better, an `EXISTS` subquery that doesn't multiply rows. With a `fetch join` plus pagination, Hibernate warns HHH90003004 and paginates in memory; paginate ids first and then load details, or use `@EntityGraph`/batch fetching. To show each order's line count on an admin page, use a counting subquery or `GROUP BY` into a DTO projection instead of loading collections.

## Tips & follow-ups

- Follow-up: use the JPA metamodel (`Product_.price`) to avoid field-name strings that only fail at runtime.
- Scoring point: a misnamed query method makes the app fail at startup, which is a benefit (fail fast).
- Alternatives: Querydsl, jOOQ, or `JpaSpecificationExecutor` with projections in Spring Data 3.x.
- **Common misconception:** "`distinct` is the proper fix for duplicate rows". It hides the symptom and costs a sort; `EXISTS` is usually correct and faster.
