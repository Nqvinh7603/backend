---
title: "How do FetchType LAZY and EAGER differ, and what should the default be?"
level: mid
access: free
order: 510
subtopic: queries-performance
tags: [fetching, lazy-loading, proxy]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-n-plus-one-problem, jpa-lazyinitializationexception-osiv, jpa-owning-side-mappedby]
quiz:
  question: "`OrderItem` has `@ManyToOne Product product` with no `fetch` set. A JPQL query loads 100 `OrderItem`s. What happens?"
  options:
    - "`product` is LAZY, so no extra queries run"
    - "Hibernate JOINs `product` into the same JPQL query"
    - "It is EAGER by default: one extra SELECT per product, N+1"
    - "An error, because `@ManyToOne` requires `fetch` to be set"
  answer: 2
  why: "To-one is EAGER by default; with `find` by id it becomes a JOIN, but with JPQL Hibernate runs an extra query per product. Make it LAZY and fetch per use case."
---

## Short answer

**LAZY** loads a relation **only when code touches it** (via a proxy); **EAGER** loads it **right away** with the parent. By default `@ManyToOne`/`@OneToOne` are **EAGER** and `@OneToMany`/`@ManyToMany` are **LAZY**; in practice make **every relation LAZY** and fetch per use case.

```mermaid
flowchart TD
  Q["query N orders"] --> E{"customer EAGER?"}
  E -->|"yes"| N["N extra SELECTs<br/>N+1"]
  E -->|"LAZY"| L["loaded only on access"]
  L --> J["when a use case needs it<br/>JOIN FETCH, @EntityGraph"]
```

**3 points to say:**

1. Defaults: **to-one EAGER, to-many LAZY**; EAGER is a single JOIN only for `find` by id, with ordinary queries it becomes **N+1**.
2. Make **every relation LAZY** and fetch per use case with **`JOIN FETCH`** or **`@EntityGraph`**.
3. Touching a LAZY proxy after the context closes throws **`LazyInitializationException`**; the **inverse** side of `@OneToOne` can't be LAZY without extra work.

## 1. What's wrong with EAGER?

- **It's fixed in the mapping** and applies to every query: a screen that needs only the order name still drags in customer, address…
- **With JPQL it isn't pre-joined**: Hibernate runs an extra SELECT per row, i.e. **N+1 you can't turn off**.

LAZY lets you choose the fetch plan per query.

## 2. How do you write LAZY + per-use-case fetching?

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);   // 1 query, customer included
```

## 3. Why is a LAZY `@OneToOne` still loaded immediately?

On the **inverse side** (`mappedBy`) the table has no foreign-key column. Hibernate must know whether the value is `null` or a proxy, so it **has to query**. Fixes:

- **`@MapsId`**: share the primary key and map only one direction, from the owning side.
- **Bytecode enhancement** with lazy loading.
- Change it to `@ManyToOne` or a separate query.

## 4. What's the LAZY trap?

A proxy can only load while **the persistence context is open**. Touching it after the transaction closes throws **`LazyInitializationException`**.

## Follow-up questions

- **Does `getId()` on a LAZY proxy query?** No, the id is already in the proxy.
- **Preventing SQL-count regressions?** Query-count tests: datasource-proxy, Hypersistence `SQLStatementCountValidator`.
- **Is `@LazyToOne` still used?** Deprecated since Hibernate 6.2; turning on bytecode enhancement is enough.
- **LAZY is set but the log still shows the relationship query?** Something touches it: Lombok `@Data`'s `toString()`/`equals()`, Jackson serializing the entity, or a log line printing the whole object. Exclude relationships from `toString`/`equals` and return DTOs.
- **Trap:** "EAGER produces one JOIN, so it's efficient." Only for `find` by id; with ordinary queries it becomes N+1.
