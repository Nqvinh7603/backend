## Summary

On 14/10 (02:10–02:44 UTC), release 2026.10.2 changed the default page size of the back-office orders screen from 20 to 200. GET /api/orders went from 120 ms to 1–4 s (p99 3.8 s) and order-service's SQL statements per second grew almost sevenfold while traffic stayed flat. The cause was an N+1: the mapper read the customer and the order lines (LAZY associations) of every order, so a page of 200 ran 402 SQL statements. About 40 support and operations staff were slowed down for 34 minutes; shoppers were not affected.

## Timeline (UTC)

| Time | Event |
| --- | --- |
| 02:08 | Argo CD rolls out 2026.10.2 (ADM-412: default page size 20 → 200) |
| 02:10 | Both pods on the new version; p99 rises to 1–4 s, SQL statements/s from about 400 to 2,600 |
| 02:14 | autovacuum of table `orders` (unrelated, done in 4 s) |
| 02:20 | Alert OrdersListSlow (SEV3) fires: p99 3.6 s |
| 02:22 | On-call acknowledges INC-1027 |
| 02:24 | pgwatch: Postgres CPU 61% (order-service 46%, reporting flat at 14%), no slow queries, `orders_created_at_idx` still used; top statement by calls is `customers where id=$1`, 1,204 calls/s |
| 02:27 | Trace of a 3.4 s request: 402 SELECT spans, 2.5 s waiting for a connection, 6 ms JSON serialization |
| 02:31 | `org.hibernate.SQL` turned on for one minute: one traceId shows 1 orders query, 1 count, then 200 × customers and 200 × order_items |
| 02:33 | jstack: busy threads all sit in lazy initialization called from `OrderSummaryMapper.toSummary` lines 13 and 14 |
| 02:41–02:44 | Mitigation: default page size overridden back to 20, 2 pods restarted; p99 back to 120 ms |
| 02:47 | Alert resolves |
| 15/10 | N+1 fix deployed (3 statements per page), 200 re-enabled: p99 95 ms |

## Root cause

`OrderRepository.findPage` reads only the `orders` table; `Order.customer` and `Order.items` are `FetchType.LAZY`. `OrderSummaryMapper.toSummary` calls `order.getCustomer().getName()` and `order.getItems().size()`, and each triggers one SELECT per row. A page costs `2 + 2 × size` statements: 42 at size=20 (wasteful, but nobody noticed), 402 at size=200.

Each statement takes about 1.3 ms, so there is no "slow query" to catch. The cost is the number of round trips: 402 × 1.3 ms plus lazy initialization, and the request holds a connection the whole time, so the pool runs 9–10/10 busy and later requests queue. The busy pool is a consequence, not the cause.

## Fix

Fetch exactly what the page needs with a fixed number of statements: JOIN FETCH the customer in the page query, and count the lines of the whole page with one `group by`.

```java
Page<Order> result = orders.findPageWithCustomer(page, size);           // JOIN FETCH + count
List<Long> ids = result.content().stream().map(Order::getId).toList();
Map<Long, Integer> itemCounts = orderItems.countByOrderIdIn(ids);        // where order_id in (...) group by
return OrderPageDto.of(result.map(o -> mapper.toSummary(o, itemCounts.getOrDefault(o.getId(), 0))));
```

3 statements per page whether the size is 10 or 200. `items` is not JOIN FETCHed as well: fetching a collection with pagination makes Hibernate load everything and paginate in memory (HHH90003004).

Why not the quick fixes: lowering the page size only hides the bug (still 42 statements per page) and breaks the product requirement; caching customer names is still N+1 for every customer not cached yet; `findAll()` on customers reads 480,000 rows per request; a bigger pool pushes more load onto a database already at 61% CPU.

## Prevention

- A statement-count test (datasource-proxy / Hibernate Statistics) for every list endpoint: the count must not grow with the page size.
- Alert on SQL statements per request (`statements / request > 20`), not only on latency.
- Enable `hibernate.default_batch_fetch_size` as a safety net for lazy loads that slip through.
- Review rule: mappers and DTOs never walk LAZY associations; what a screen needs is fetched explicitly by its query.
- Page sizes and data limits are performance changes: load test with production-sized data before release.

## Interview: "Tell me about an incident you handled"

**Situation**: after a release raised the default page size from 20 to 200, our internal orders screen went from 120 ms to almost 4 s. **Task**: I was on call; I had to make the screen usable again and find out why a small config change was so expensive. **Action**: traffic was flat but SQL statements grew almost sevenfold and no query was slow, so I suspected the count, not the speed. Turning on SQL logging for one minute showed one request running 402 statements: the page query, then 200 pairs of customer and order-line selects. I mitigated by temporarily setting the page size back to 20, then changed the mapper to use a JOIN FETCH and one `group by` count. **Result**: 3 statements per page and p99 95 ms for pages of 200; the team added statement-count tests to CI for every list endpoint.

## What interviewers ask next

- *Why not just switch to EAGER?* EAGER applies everywhere `Order` is read, including places that do not need it, and JPQL queries still N+1 with it (Hibernate runs the extra selects after the query). Keep LAZY and fetch explicitly per use case.
- *What is wrong with JOIN FETCH of a collection plus pagination?* Hibernate cannot `limit` a row-multiplied result, so it loads everything and paginates in memory (warning HHH90003004). Page the ids first, then fetch the collections for that id list.
- *Is `default_batch_fetch_size` enough?* It batches lazy loads into `where id in (...)`, turning 400 statements into about 10. A good safety net, but a list screen should still have its own query that returns only the columns it shows (a projection).
- *How do you catch this before production?* A statement-count test with more than one page of data, and a statements-per-request metric on the dashboard.
