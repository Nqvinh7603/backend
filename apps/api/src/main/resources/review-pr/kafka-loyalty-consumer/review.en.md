**Request changes.** As written, the consumer can both lose events and award points twice, so customer balances will drift in both directions.

**Blocking**
- `OrderPaidListener.java:28` with `application.yml:15-16`: work is handed to an executor while auto-commit commits offsets on the next poll; a restart drops every queued event (at-most-once). Process synchronously and let the container commit.
- `OrderPaidListener.java:18`: the fixed pool has an unbounded queue and 8 threads that break per-partition ordering.
- `LoyaltyService.java:27` and `:31`: `addPoints` has no event id, so every redelivery awards again, and read-add-write loses concurrent updates. Record the event id in the same transaction and increment atomically in SQL.

**Should fix**
- `OrderPaidListener.java:36-37`: `catch (Exception)` plus a warn turns a DB outage into silently skipped events. Let exceptions reach a `DefaultErrorHandler` with backoff and a DLT.

**What's good**
- Points use `BigDecimal` with explicit `RoundingMode.DOWN` and `longValueExact()`, no floating point.
- The payload is parsed in the listener with a typed `OrderPaidEvent` instead of passing raw maps around.

**Tests to add**
- An integration test with Testcontainers Kafka: publish the same `order.paid` record twice and assert the balance grew once.
- Kill the consumer after polling but before processing, restart, and assert no event was lost.
