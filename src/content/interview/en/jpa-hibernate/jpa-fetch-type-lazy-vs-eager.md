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

LAZY loads a relation only when code touches it; EAGER loads it right away with the parent. Make every relation LAZY and fetch it in the queries that need it.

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

## 1. `@ManyToOne` is EAGER by default

JPA makes to-one relations (`@ManyToOne`, `@OneToOne`) EAGER by default and collections LAZY. So if `Order` has `@ManyToOne Customer customer` with no `fetch`, every read of an order brings the customer along, even on a page that only shows order numbers.

With `em.find` by id, Hibernate adds the customer through a JOIN and the log looks fine. JPQL is another matter: it runs the query you wrote, sees that `customer` must be there now, and SELECTs each customer separately. 100 orders from 100 customers means 100 more statements.

## 2. LAZY on the entity, fetch in each query

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);   // 1 query, customer included
```

With LAZY on the entity, a query that wants the customer asks for it through `@EntityGraph` or `JOIN FETCH`. Going the other way is much harder, because a single query cannot switch off an EAGER set on the entity.

## 3. Common problems with LAZY

- Touching the relation after the transaction has closed gives a `LazyInitializationException`.
- `@OneToOne` on the `mappedBy` side loads right away even when marked LAZY, since Hibernate has to ask the DB whether the other side exists. Map it one way from the side with the foreign key, usually with `@MapsId`.
- The `toString()` that Lombok `@Data` generates, Jackson, or a log line printing the whole object can all touch LAZY relations by accident.

## Follow-up questions

- **Does `getId()` on a LAZY proxy run a query?** No, the proxy already holds the id.
- **How do you notice the SQL count creeping back up?** Write tests that count statements, for example with datasource-proxy.
- **Trap:** Trying `findById`, seeing one JOIN and deciding EAGER is fast. List pages run on JPQL, and there it becomes N+1.
