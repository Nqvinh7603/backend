---
title: "How do FetchType LAZY and EAGER differ, and what should the default be?"
level: mid
access: free
order: 100
tags: [fetching, lazy-loading, proxy]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-n-plus-one-problem, jpa-lazyinitializationexception-osiv, jpa-owning-side-mappedby]
---

## Short answer

LAZY loads a relationship only when code actually touches it (via a proxy or collection wrapper); EAGER loads it together with the parent. JPA defaults: `@ManyToOne` and `@OneToOne` are EAGER, `@OneToMany` and `@ManyToMany` are LAZY. Practical rule: make every relationship LAZY, then load per use case with `JOIN FETCH` or `@EntityGraph`.

## Deep dive

EAGER is fixed at mapping time and applies to every query: a screen that only needs the order name still drags in the customer, address and so on. Worse, with JPQL EAGER associations aren't joined; Hibernate issues an extra SELECT per row — an N+1 you can't switch off. With LAZY you choose the fetch plan per query.

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);
```

The inverse side (`mappedBy`) of a `@OneToOne` is always loaded eagerly even if marked LAZY: Hibernate must know whether the value is `null` or a proxy, and the inverse table has no foreign-key column to tell it, so it has to query. Fixes: share the primary key with `@MapsId` and map only the owning direction, enable bytecode enhancement lazy loading, or switch to `@ManyToOne`/a separate query.

LAZY proxies load only while the persistence context is open; touching them after the transaction closes throws `LazyInitializationException`.

## Tips & follow-ups

- Follow-up: does `getId()` on a LAZY proxy hit the database? No, the id is already in the proxy.
- Senior angle: assert the number of SQL statements per request in tests (datasource-proxy, Hypersistence `SQLStatementCountValidator`).
- **Common misconception:** EAGER produces one JOIN, so it's efficient. Only for `find` by id; with regular queries it becomes N+1.
