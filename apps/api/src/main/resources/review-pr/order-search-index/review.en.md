**Request changes**: the new indexes do not match the query, so on a 50M-row table the search page will take seconds to tens of seconds, and nothing bounds abnormal load on the API.

**Blocking**
- `V23__order_search_indexes.sql:4-5`: single-column indexes on `status` and `created_at`; the query needs `(merchant_id, status, created_at DESC)`, otherwise it walks the whole table backwards or sorts hundreds of thousands of rows.

**Should fix**
- `CustomerOrderRepository.java:18`: `lower(email) like '%q%'` cannot use an index; searching a rare email reads every order of the merchant.
- `CustomerOrderRepository.java:20`: `Page` runs `count(*)` on every page, and `page` is unbounded, so `OFFSET` can go arbitrarily deep.
- `MerchantOrderController.java:40, :45`: `size` has no `@Max`; `size=1000000` pulls hundreds of thousands of rows onto the heap, `size=0` returns 500.

**What's good**
- The `OrderSummary` projection instead of entities, the merchant id from the session, and `CONCURRENTLY` index builds.

**Tests to add**
- `EXPLAIN (ANALYZE, BUFFERS)` on a production-sized data copy, for a small and a large merchant: expect an Index Scan on the composite index and no Sort.
- `size=1000` returns 400.
