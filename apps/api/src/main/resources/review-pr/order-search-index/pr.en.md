Adds an order search page for merchants: filter by status, search by customer email, newest first, with paging and a total count to show "Page 3 of 120".

**Changes**
- `GET /api/merchant/orders?status=&q=&page=&size=` in `MerchantOrderController`; the merchant id comes from the session.
- `CustomerOrderRepository.search`: JPQL returning `OrderSummary` directly (a projection, no entities loaded), sorted by `createdAt` descending.
- V23 adds indexes on `status` and `created_at`, the columns the query filters and sorts on. Built `CONCURRENTLY` so writes to `orders` are not blocked.

**Testing**
- Integration test (Testcontainers, 200 orders): the `PAID` filter returns the right count, searching `"nguyen"` is case-insensitive, page 2 does not repeat page 1.
- `EXPLAIN` on staging: uses `idx_orders_created_at`, 12 ms.
