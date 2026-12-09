**Request changes.** Moving side effects to events is the right direction, but the listeners run in the wrong transaction phases: a mail outage blocks sales and loyalty points are never saved.

**Blocking**
- `OrderEventListeners.java:28-30`: a plain `@EventListener` sends the email inside the order's transaction; an SMTP error rolls the order back, a slow relay holds DB connections, and a failed commit still leaves a confirmation in the inbox.
- `LoyaltyService.java:25` (called at `OrderEventListeners.java:37`): `REQUIRED` from an `AFTER_COMMIT` listener joins the committed transaction, so the ledger insert is never flushed. Use `REQUIRES_NEW`.

**Should fix**
- `AsyncConfig.java:16`: `newCachedThreadPool()` has no thread limit; a slow analytics collector turns into thousands of threads. Use a bounded `ThreadPoolTaskExecutor`.

**What's good**
- The event carries ids and values, not the `Order` entity, so listeners never touch a detached entity.
- The unique `order_id` on the points ledger makes awarding idempotent.

**Tests to add**
- A `@SpringBootTest` against a real database (no mocked repository) that places an order and asserts `loyaltyService.balance(...)` increased.
- A test where `OrderMailer` throws, asserting the order is still committed.
