**Request changes.** The list endpoint loads the entire orders table on every call, which will take the service down as soon as the table is large.

**Blocking**
- `OrderService.java:19` calls `findAll(Sort)` with no limit, and `OrderController.java:20` exposes it with no page parameters: 2 million orders means 2 million entities on the heap per request.

**Should fix**
- `OrderService.java:23` and `:24` touch the lazy `customer` and `items` for every order: up to 1 + 2N queries (N+1) while mapping to the DTO.

**What's good**
- The endpoint returns a small `OrderSummaryResponse` record instead of the entity, so the API contract is independent of the mapping.
- The query runs in a `readOnly` transaction with an explicit sort by `createdAt`.

**Tests to add**
- A `@DataJpaTest` with 50 orders that counts statements (Hibernate statistics) for one page: it should be 1 or 2, not 101.
- A controller test asking for `size=10000` gets at most the configured max page size.
