## Summary

On the 12.12 pre-sale evening (02/12, 13:04–13:44 UTC) the card acquirer slowed down to a p99 of about 2.5 s. payment-service calls it with a 2 s read timeout and retries up to 3 times, but it generated a new Idempotency-Key on every attempt. When a request timed out after the acquirer had already captured the money, the retry looked like a brand-new charge. 1,684 orders (about 1.8% of the window) were charged 2 or 3 times, about 2.1 billion VND to refund. Our error rate stayed at 0.3%, so the only signals were money metrics and support tickets.

## Timeline (UTC)

| Time | Event |
| --- | --- |
| 13:00 | 12.12 pre-sale goes live, traffic up from 34 to 41 payments/s |
| 13:03 | The acquirer starts degrading (their status page, posted 13:24) |
| 13:04 | First `Read timed out` and `Retrying charge for order … attempt 2/3`; client-side p99 flat at 2,000 ms |
| 13:09 | Captured charges per PAID order passes 1.005 |
| 13:11 | First support ticket tagged `double_charge` |
| 13:14 | Alert PaymentsCapturedPerPaidOrderHigh (SEV1) fires at 1.021 |
| 13:15 | Kafka rebalance in notification-service; ruled out (not in the payment path) |
| 13:16 | On-call acknowledges INC-2412 |
| 13:19 | Acquirer dashboard: 0 idempotent replays in 60 min, 412 references charged under 2+ different keys |
| 13:29 | Traces: every double-charged order has one POST /api/payments, with a timeout then a retry carrying a new key |
| 13:44 | Mitigation: read timeout 2 s → 5 s; timeouts and duplicates stop |
| 13:50 | Alert resolves |
| 13:52 | The acquirer recovers |
| 14:05 | Hotfix deployed: key derived from the order (`pay-<orderId>`) |
| 14:10 | Reconciliation: 1,684 orders (1,531 twice, 153 three times); 30-day backfill finds 214 more |
| 14:12 | Refund batch starts, customers emailed |
| 14:15 | Read timeout back to 2 s |

## Root cause

`PaymentService.pay` passes `attempt -> acquirer.charge(chargeRequest(order))` to `RetryTemplate`, and `chargeRequest` creates `UUID.randomUUID()` as the Idempotency-Key. The retry runs the whole callback again, so each attempt carries a fresh key.

A timeout only means "no answer in 2 s"; it does not mean "not charged". With the acquirer at p99 2.5 s, 4.6% of requests timed out, and about 40% of those had already captured. The acquirer honours idempotency keys, but only if the same key comes back: with a new key it correctly processed the retry as a new charge. That is why idempotent replays stayed at 0. The same bug had been happening quietly at normal latency (214 orders in 30 days); the slow acquirer just turned it from rare into 1.8%.

## Fix

The key identifies the payment intent (the order), not the HTTP attempt. Build the request once, outside the retry, from a key that stays the same if order-service calls again after a 504:

```java
AcquirerClient.ChargeRequest request = new AcquirerClient.ChargeRequest(
        "pay-" + order.id(), order.id(), order.cardToken(), order.amount(), order.currency());
AcquirerClient.Charge charge = retry.execute("charge for order " + order.id(),
        attempt -> acquirer.charge(request));   // same key on every attempt → replay, never a 2nd capture
```

Retries stay (a request lost before reaching the acquirer must still become a sale); 4xx is still never retried. Why not the quick fixes: disabling retries turns lost requests into lost sales and leaves captured-but-PENDING orders; a longer timeout only lowers the frequency; marking a timeout FAILED takes the money and fails the order; a UUID per call still double charges when order-service retries a 504.

## Prevention

- Rule and test: an Idempotency-Key is derived from or stored with the business entity, never generated inside a retry callback; a contract test replays a "charged then timeout" response.
- Alert on money, not only on errors: captures per PAID order and unmatched `charge.captured` webhooks, with a daily reconciliation against the settlement report.
- Track `Idempotent-Replayed` responses: zero replays while retries are happening means the keys are wrong.
- Fault-injection test with a stub acquirer (capture then drop the response) before each sale event.
- Unknown outcomes (504) go to a PENDING_PAYMENT reconciliation that queries the acquirer by reference instead of failing the order.

## Interview: "Tell me about an incident you handled"

**Situation**: during a sale event our acquirer got slow and about 1.8% of orders were charged twice, while our error rate looked normal. **Task**: I was on call; stop the double charges, find out why idempotency did not protect us, and get the money back to customers. **Action**: I followed one double-charged order through tracing: one request, a read timeout, then a retry with a different Idempotency-Key, and the acquirer's dashboard showed zero idempotent replays. We mitigated by raising the read timeout above the acquirer's p99, then shipped a fix that derives the key from the order so every retry, ours or the caller's, replays the original charge. Reconciliation found every duplicate and we refunded them proactively. **Result**: duplicates went to zero within minutes of the mitigation, all 1,684 customers were refunded the same evening, and we added money-based alerts and a fault-injection test that would have caught it, since it had been happening at a low rate for a month.

## What interviewers ask next

- *Why not just disable retries?* A timeout can also mean the request never arrived; without retries those become lost sales, and captured-but-timed-out orders are left PENDING with the customer's money taken.
- *Why not a random UUID generated once per request?* It fixes our own retries, but order-service retries a 504 with a new call; the key must be tied to the payment intent and survive across calls and pods.
- *What if the customer pays again with another card after a decline?* That is a new payment intent: store an attempt number or a new key on the order, so a retry of the same attempt replays and a new attempt charges.
- *How would you detect this earlier?* Ratio of captures to paid orders, unmatched webhooks, and replays = 0 while retries > 0. Error-rate alerts cannot see it because the retries succeed.
- *Is a longer timeout a fix?* No. It reduces how often it happens; any timeout after the capture still double charges.
