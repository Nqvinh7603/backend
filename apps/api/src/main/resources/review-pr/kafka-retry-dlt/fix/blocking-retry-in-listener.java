// Non-blocking retries: a failed record is re-published to delay topics
// (payment.succeeded-retry-0, -1, ...) and consumed again after the backoff.
// The main partition keeps flowing; the consumer thread never sleeps.
@RetryableTopic(
        attempts = "6",
        backoff = @Backoff(delay = 1000, multiplier = 2.0, maxDelay = 16000),
        include = EInvoiceUnavailableException.class,
        dltTopicSuffix = ".DLT")
@KafkaListener(topics = "payment.succeeded", groupId = "billing-receipts")
public void onPaymentSucceeded(ConsumerRecord<String, String> record) throws JsonProcessingException {
    PaymentSucceeded event = objectMapper.readValue(record.value(), PaymentSucceeded.class);
    invoiceService.issueInvoice(event.paymentId(), event.customerId(), event.amount());
    receiptService.sendOnce(event);
}

@DltHandler
public void onDeadLetter(ConsumerRecord<String, String> record) {
    log.error("payment.succeeded {} moved to DLT", record.key());   // alert on-call
}

// Trade-off: retry topics give up ordering for the failed record; fine for receipts.
