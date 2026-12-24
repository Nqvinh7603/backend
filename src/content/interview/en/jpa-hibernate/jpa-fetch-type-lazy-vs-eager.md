---
title: "How do FetchType LAZY and EAGER differ, and what should the default be?"
level: mid
access: pro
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
  wrong:
    - "LAZY is the default for `@OneToMany` and `@ManyToMany`. To-one links such as `@ManyToOne` default to EAGER."
    - "The automatic JOIN only happens for `find` by id. With JPQL, Hibernate runs your query as written, then loads `product` separately."
    - "`fetch` is optional; when omitted, `@ManyToOne` takes its EAGER default and nothing fails."
---

## Short answer

**LAZY** loads a relation **only when code touches it**; **EAGER** loads it **immediately** with the parent. By default `@ManyToOne`/`@OneToOne` are **EAGER** and collections are LAZY. In practice: make **every relation LAZY** and load what each use case needs.

```mermaid
flowchart TD
  Q["query N orders"] --> E{"customer EAGER?"}
  E -->|"yes"| N["N extra SELECTs<br/>N+1"]
  E -->|"LAZY"| L["load only when touched"]
  L --> J["JOIN FETCH when needed"]
```

**3 points to say:**

1. To-one relations are EAGER by default.
2. EAGER with JPQL usually becomes N+1.
3. Touching LAZY data after the session closes fails.

## 1. What is wrong with EAGER?

Like a phone that forces you to buy the case too: you always carry it, even when you do not need it.

- It applies to **every** query: a screen that only needs order names still drags in the customer.
- With JPQL, Hibernate runs one extra SELECT per row: an N+1 you cannot turn off.

## 2. How do you write LAZY and load on demand?

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);   // 1 query, customer included
```

## 3. What are the LAZY traps?

- Touching a relation after the transaction closes: `LazyInitializationException`.
- `@OneToOne` on the side without the foreign key (`mappedBy`) still loads eagerly; use `@MapsId` or map it one way.
- Lombok `@Data`, Jackson or logging a whole object can touch LAZY relations by accident.

## Follow-up questions

- **Does `getId()` on a LAZY proxy query?** No, the proxy already holds the id.
- **How do you stop the SQL count creeping back?** Write tests that count SQL statements (datasource-proxy).
- **Trap:** "EAGER makes one JOIN, so it is fast." Only for `find` by id; ordinary queries turn into N+1.
