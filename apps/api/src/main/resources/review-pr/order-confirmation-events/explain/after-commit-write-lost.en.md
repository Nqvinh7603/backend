# The AFTER_COMMIT write joins a transaction that has already committed

An `AFTER_COMMIT` listener runs after the database commit but before Spring's cleanup, so the order's `EntityManager` is still bound to the thread and marked active. With the default `REQUIRED`, `awardForOrder` joins that finished transaction, and its own commit is a no-op because it did not start it. `ledger.save` only queues the insert; nothing flushes or commits it, and it is discarded when the `EntityManager` closes. No exception, no log: every order earns zero points.

Fix: run the write in its own transaction with `@Transactional(propagation = Propagation.REQUIRES_NEW)` on `awardForOrder` (Spring's javadoc for `afterCommit` says exactly this), or make the listener `@Async` so it runs on another thread with nothing bound. Add a test that places an order and then reads the balance from the database.
