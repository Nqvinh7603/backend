# The receipt email is sent again on every retry

`handle` sends the email first and then calls the e-invoice API, and the retry loop repeats the whole of `handle`. When the invoice call fails, the email has already gone out, so a 2-minute API hiccup sends the customer 6 identical "payment received" emails. Redeliveries add more: after a rebalance the record is consumed again from the start. The invoice step is idempotent per `paymentId`; the email step is not, and it runs before the step that fails.

Fix: retry only the failing step, and put the side effect that cannot be undone last and behind a dedupe check. Issue the invoice first (idempotent), then send the email once, guarded by a `receipt_sent` row keyed by `paymentId` (insert, and skip if it already exists), or hand the email to an outbox so a retry never repeats it.
