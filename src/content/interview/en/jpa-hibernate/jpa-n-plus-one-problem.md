---
title: "What is the N+1 query problem, and how do you detect and fix it?"
level: senior
access: free
order: 140
tags: [n-plus-one, performance, fetching]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-fetch-type-lazy-vs-eager, jpa-lazyinitializationexception-osiv, jpa-entity-vs-dto-api-response]
---

## Short answer

N+1 is when one query fetches N parent rows and then accessing each row's relationship fires N more queries. 100 orders become 101 SQL statements; a few ms each adds up to hundreds of ms. Detect it by counting SQL statements per request; fix it with `JOIN FETCH`/`@EntityGraph`, batch fetching, or DTO projections.

## Deep dive

```java
List<Order> orders = orderRepo.findAll();                 // 1 query
orders.forEach(o -> o.getCustomer().getName());           // +N queries
```

Detection:

- SQL logging (`org.hibernate.SQL`) or Hibernate statistics (`generate_statistics`).
- Tests asserting statement counts (datasource-proxy, Hypersistence Utils) to block regressions in CI.
- APM (New Relic, Datadog) showing the same SELECT repeated within one trace.

Fixes and trade-offs:

| Fix | When | Caveats |
|---|---|---|
| `JOIN FETCH` / `@EntityGraph` | To-one relationships, or one collection | Collection joins multiply rows; pagination happens in memory; two bags at once throw `MultipleBagFetchException` |
| `@BatchSize(size = 50)` / `default_batch_fetch_size` | Several collections, paginated lists | N+1 becomes 1 + N/50 `IN (...)` queries |
| DTO projection | Read-only screens | Fewest columns, nothing in the context |
| Two-step | Pagination + collections | Query ids for the page, then `JOIN FETCH ... where id in :ids` |

EAGER is not a fix: with JPQL it still produces N+1 and applies to every query.

## Tips & follow-ups

- Senior angle: N+1 also happens outside the ORM, such as HTTP/Redis calls inside a loop; the cure is the same — batch.
- Follow-up: does a collection `JOIN FETCH` duplicate parents? Hibernate 6 deduplicates entities automatically; older versions needed `distinct`.
- **Common misconception:** N+1 only comes from LAZY. EAGER causes N+1 too, you just can't turn it off.
