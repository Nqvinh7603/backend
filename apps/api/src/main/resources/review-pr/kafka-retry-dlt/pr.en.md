When payment-service publishes `payment.succeeded`, billing must email the customer a receipt and register an e-invoice with the tax authority's system. This PR adds the consumer for that topic.

**Changes**
- `PaymentSucceededListener`: sends the receipt, then calls `InvoiceService.issueInvoice` (already idempotent per `paymentId`).
- The e-invoice API is flaky for a few minutes every day, so the listener retries with exponential backoff of 1, 2, 4, 8, 16 s; after 6 attempts it moves the message to `payment.succeeded.DLT` so nothing is lost. A payload that cannot be parsed goes to the DLT right away.
- `ack-mode: record` with auto-commit off: an offset is committed only after its record is fully processed.

**Testing**
- Sent 100 events to a local Kafka: 100 emails (MailHog) and 100 invoices in the sandbox.
- Mocked the invoice API to fail twice and then succeed: the invoice is still issued, nothing goes to the DLT.
