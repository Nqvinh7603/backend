// Idempotent step first, the irreversible side effect last and only once.
private void handle(PaymentSucceeded event) {
    invoiceService.issueInvoice(event.paymentId(), event.customerId(), event.amount()); // may throw, safe to repeat
    receiptService.sendOnce(event);
}

// ReceiptService
@Transactional
public void sendOnce(PaymentSucceeded event) {
    // INSERT ... ON CONFLICT (payment_id) DO NOTHING; 0 rows means this receipt was already sent.
    if (receiptLog.markSent(event.paymentId()) == 0) {
        return;
    }
    receiptMailer.sendReceipt(event.customerEmail(), event.paymentId(), event.amount());
    // A crash right after the mail but before commit can still send twice;
    // for exactly-once delivery put the mail in an outbox table and send it from there.
}
