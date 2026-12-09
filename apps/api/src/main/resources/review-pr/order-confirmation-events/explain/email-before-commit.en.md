# The email is sent inside the transaction, before the commit

`@EventListener` runs synchronously inside `publishEvent`, so `sendConfirmation` runs in the middle of `placeOrder`'s transaction. If the SMTP relay is down, the exception propagates out of `placeOrder` and rolls the order back: a mail outage stops all sales. If the relay is slow (5 s), every checkout holds its database connection 5 s longer. And Hibernate usually inserts the order row only when it flushes at commit; when the commit fails (constraint violation, failover), the customer already has a confirmation for an order that does not exist.

Fix: `@TransactionalEventListener(phase = AFTER_COMMIT)` plus `@Async` on a bounded executor, so mail runs after the commit and its failure cannot touch the order. If the email must never be lost, write an outbox row in the order's transaction and send from it.
