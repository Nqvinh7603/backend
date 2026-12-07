Adds `GET /api/orders` so the admin page can list orders, newest first.

**Changes**
- `OrderSummaryResponse`: a small DTO for one list row (order id, customer name, item count, total, status, created date).
- `OrderService.listOrders()`: reads orders in a read-only transaction, sorted by `createdAt` descending.
- `OrderController`: adds the list route next to the detail route. `SecurityConfig` already restricts every admin `/api/**` route to ADMIN.

**Testing**
- Ran locally with 20 sample orders: correct order and item counts.
