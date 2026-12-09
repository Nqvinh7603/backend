**Request changes.** Row locks fix the overselling, but the way they are taken and held will turn the next flash sale into deadlocks and an exhausted connection pool.

**Blocking**
- `CheckoutService.java:34-35`: rows are locked in the order the client sent, so carts [A, B] and [B, A] deadlock. Lock all SKUs in one query sorted by SKU.
- `CheckoutService.java:43`: the payment HTTP call runs inside the transaction while every SKU row is locked; a 3 s provider stalls all checkouts of those SKUs and drains Hikari. Reserve, commit, then pay.

**Should fix**
- `CheckoutService.java:57-58`: retrying inside the same transaction cannot succeed; after a deadlock the transaction is aborted or rollback-only. Retry the whole transaction from a caller bean.

**What's good**
- `PESSIMISTIC_WRITE` plus an availability check under the lock is the right tool for a hot counter that must never go negative.
- `CheckoutRequest` bounds cart size and quantity, so one request cannot lock thousands of rows.

**Tests to add**
- Two concurrent checkouts with carts [A, B] and [B, A] on a real PostgreSQL (Testcontainers), using a latch so both hold their first lock: both must succeed.
- A checkout with a payment stub that sleeps 3 s while a second checkout on the same SKU measures its wait.
