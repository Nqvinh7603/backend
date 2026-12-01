---
title: "What is a JPA Specification, how does it differ from query methods, and how do you use it for dynamic filters?"
level: mid
access: pro
order: 440
subtopic: spring-data-queries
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
---

## Short answer

A **query method** (`findByStatusAndPriceBetween`) is built from the method name and fits fixed queries. A **`Specification`** is a Criteria API predicate piece **combined at runtime** with `and`/`or`, fitting search screens with many optional filters without writing 2^n methods.

```mermaid
flowchart TD
  F["form: price, brand, tag"] --> S["each filter<br/>one Specification"]
  S --> N{"Parameter empty?"}
  N -->|"yes"| X["return null: skip it"]
  N -->|"no"| W["combine and, or<br/>at runtime"]
  W --> Q["repo.findAll spec, pageable"]
```

**3 points to say:**

1. **Query methods** for fixed queries, **`@Query`** for explicit JPQL, **`Specification`** for dynamic filters; return **`null`** to skip a condition.
2. **OR within a group, AND between groups**: `(price A OR price B) AND brand IN (...)`.
3. Filtering on a child table with a join causes **duplicate rows and wrong totals**; use an **`EXISTS`** subquery instead of `distinct`.

## 1. How do the three ways of declaring a query differ?

| Approach | Fits | Note |
|---|---|---|
| Query method | Few, fixed conditions | A wrong name fails the app at startup (fail fast) |
| `@Query` | Explicit JPQL/SQL | With both a `findBy...` name and `@Query`, `@Query` wins |
| `Specification` | Dynamic filters | Conditions combined at runtime |

## 2. How do you write a Specification?

```java
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
static Specification<Product> priceIn(List<PriceRange> rs) {
    return (root, q, cb) -> rs.isEmpty() ? null : cb.or(rs.stream()
        .map(r -> cb.between(root.get("price"), r.min(), r.max())).toArray(Predicate[]::new));
}
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable); // repo extends JpaSpecificationExecutor
```

Returning **`null`** means "skip this condition".

## 3. How do you combine AND/OR correctly?

**OR within a group, AND between groups.** Two price ranges and two brands:

```sql
(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')
```

Common mistakes: AND everything (nothing matches), OR everything (too much matches), missing parentheses in hand-written SQL.

## 4. What is the trap when filtering on a child table?

`root.join("tags")` repeats each parent row once per matching child: **duplicate rows on the page, wrong totals**.

- **Quick fix**: `query.distinct(true)`.
- **Better fix**: an **`EXISTS`** subquery, which doesn't multiply rows.

## Follow-up questions

- **How do you avoid misspelled field names?** Use the JPA metamodel (`Product_.price`); a typo becomes a compile error.
- **`fetch join` with pagination?** Hibernate warns HHH90003004 and paginates in memory; page the ids first then load details, or use `@EntityGraph`/batch fetching.
- **Alternatives?** Querydsl, jOOQ.
- **Trap:** "`distinct` is the standard fix for duplicate rows." It hides the symptom and costs a sort; `EXISTS` is usually correct and faster.

::::deep[The Criteria API underneath, and Spring Data JPA 4]
A `Specification` is just a lambda over the **Criteria API**'s `Root`, `CriteriaQuery` and `CriteriaBuilder` (JPA's standard API for building queries in code). When you need something a Specification can't do, such as arbitrary selected columns, `GROUP BY`, or querying tables without a mapped relationship, write Criteria directly in a custom repository via `EntityManager.getCriteriaBuilder()`. Spring Data JPA 4.0 adds `PredicateSpecification` (takes only `From` and `CriteriaBuilder`, shared by select, update and delete) along with `UpdateSpecification` and `DeleteSpecification`.
::::

::::deep[Counting child rows on a list page]
If an admin page has to show "how many lines does this order have", don't load the collection and call `size()`. Use a counting subquery or a `GROUP BY` that returns a DTO projection: one SQL statement, no N+1, no entities in the persistence context. `JpaSpecificationExecutor` also supports projections through `findBy(spec, q -> q.as(Dto.class).page(pageable))`.
::::
