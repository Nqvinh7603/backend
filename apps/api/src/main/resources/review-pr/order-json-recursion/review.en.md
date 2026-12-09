**Request changes.** The new endpoint serializes a bidirectional entity graph, so every call fails, and the EAGER change slows down every other order query to work around a problem a DTO avoids.

**Blocking**
- `OrderController.java:26` returns the `Order` entity and `OrderItem.java:52` exposes `getOrder()`: Jackson loops order, items, order until it fails, so the endpoint fails on every call.

**Should fix**
- `Order.java:37` makes `items` EAGER for the whole application: `listForCustomer` now runs one extra SELECT per order (N+1) for data it never reads.

**What's good**
- `getOrder` is read-only and maps a missing id to the existing `OrderNotFoundException` (404).
- `OrderItem` keeps `setOrder` package-private, so the relationship is still managed only through `Order.addItem`.

**Tests to add**
- A `@WebMvcTest` (or `MockMvc` with a real JSON mapper) calling `GET /api/admin/orders/1` for an order with 2 items, expecting 200 and the item fields. It fails today.
- A query-count test for `listForCustomer` with 10 orders, expecting 1 statement.
