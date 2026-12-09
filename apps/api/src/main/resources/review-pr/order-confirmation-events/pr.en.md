`OrderService.placeOrder` now publishes an `OrderPlacedEvent`, and each side effect of a new order lives in its own listener instead of growing the service.

**Changes**
- `OrderService`: publishes `OrderPlacedEvent` after saving the order.
- `OrderEventListeners`: confirmation email; loyalty points on `AFTER_COMMIT` so only committed orders earn points; analytics on `AFTER_COMMIT` and `@Async` because the collector is slow.
- `LoyaltyService.awardForOrder`: 1 point per 10,000 VND, written to the points ledger (unique `order_id`).
- `AsyncConfig`: `eventExecutor` for async listeners; it grows with the load, so a traffic spike never queues analytics behind a fixed pool.

**Testing**
- `@SpringBootTest` placing an order with mocked `OrderMailer` and `AnalyticsClient`: email sent once, analytics called once.
- Order with an invalid line (exception in `placeOrder`): no points awarded.
