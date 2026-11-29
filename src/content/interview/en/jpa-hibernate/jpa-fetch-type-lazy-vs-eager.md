---
title: "How do FetchType LAZY and EAGER differ, and what should the default be?"
level: mid
access: free
order: 410
subtopic: queries-performance
tags: [fetching, lazy-loading, proxy]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-n-plus-one-problem, jpa-lazyinitializationexception-osiv, jpa-owning-side-mappedby]
---

## Short answer

**LAZY** loads a relation **only when code actually touches it** (through a proxy or a collection wrapper); **EAGER** loads it **right away** with the parent. JPA defaults: `@ManyToOne` and `@OneToOne` are **EAGER**; `@OneToMany` and `@ManyToMany` are **LAZY**. The practical rule: make **every relation LAZY**, then load per use case with `JOIN FETCH` or `@EntityGraph`.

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

## Summary

- LAZY: load on access; EAGER: load immediately.
- Defaults: to-one EAGER, to-many LAZY.
- Make every relation LAZY, fetch per use case.
- An inverse-side `@OneToOne` can't be LAZY without extra work.

## Follow-up questions

- **Does `getId()` on a LAZY proxy query?** No, the id is already in the proxy.
- **Preventing SQL-count regressions?** Query-count tests: datasource-proxy, Hypersistence `SQLStatementCountValidator`.
- **Is `@LazyToOne` still used?** Deprecated since Hibernate 6.2; turning on bytecode enhancement is enough.
- **LAZY is set but the log still shows the relationship query?** Something touches it: Lombok `@Data`'s `toString()`/`equals()`, Jackson serializing the entity, or a log line printing the whole object. Exclude relationships from `toString`/`equals` and return DTOs.
- **Trap:** "EAGER produces one JOIN, so it's efficient." Only for `find` by id; with ordinary queries it becomes N+1.
