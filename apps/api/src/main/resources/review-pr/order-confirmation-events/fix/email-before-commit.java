/** Runs only after the order is committed, on a bounded executor, off the request thread. */
@Async("eventExecutor")
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
public void sendConfirmation(OrderPlacedEvent event) {
    // A mail failure can no longer roll back the order or slow down checkout.
    // If the email must never be lost (crash right after commit), use an outbox row instead.
    mailer.sendOrderConfirmation(event.customerEmail(), event.orderId(), event.total());
    log.info("Confirmation email sent for order {}", event.orderId());
}
