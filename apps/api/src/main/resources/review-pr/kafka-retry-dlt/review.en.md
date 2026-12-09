**Request changes.** Retries and a DLT are the right idea, but doing them by hand inside the listener turns a daily e-invoice hiccup into a consumer-group outage and a flood of duplicate emails.

**Blocking**
- `PaymentSucceededListener.java:57`: `Thread.sleep` on the consumer thread; up to 31 s per record, so during an outage the consumer misses `max.poll.interval.ms`, is kicked out, and the group rebalances over and over.

**Should fix**
- `PaymentSucceededListener.java:63`: the receipt email sits inside the retried block, before the step that fails; one hiccup sends the customer up to 6 emails.
- `PaymentSucceededListener.java:68`: the DLT record drops the key, the headers and the error, and the send is not awaited, so a failed DLT write loses the payment.

**What's good**
- Auto-commit is off with `ack-mode: record`, so offsets are committed only after a record is handled.
- Only `EInvoiceUnavailableException` is retried; a payload that cannot be parsed goes straight to the DLT instead of being retried.

**Tests to add**
- Embedded Kafka with the invoice API down for 6 minutes and `max.poll.interval.ms` lowered: assert no rebalance and that other payments keep being processed.
- Invoice API failing twice then succeeding: assert exactly one receipt email.
