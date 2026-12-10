## Summary

On Black Friday evening (27/11, 12:01–12:41 UTC) the payment provider PayGate slowed from 150 ms to about 600 ms. checkout-service called PayGate inside its database transaction, so every checkout held a pooled connection for the whole provider wait. The 10-connection pool of each pod ran dry, requests waited past the 1000 ms connection timeout and got 503. About 38% of checkouts failed for 40 minutes. Postgres itself was idle the whole time.

## Timeline (UTC)

| Time | Event |
| --- | --- |
| 12:00 | PayGate starts degrading (their status page, posted 12:19) |
| 12:01 | `Slow call POST /v2/charges` warnings; Hikari pending climbs from 0 to 20 |
| 12:02 | First `Connection is not available, request timed out after 1000ms`; 5xx rises |
| 12:06 | Alert CheckoutHighErrorRate (SEV2) fires at 31.8% |
| 12:08 | On-call acknowledges INC-2311 |
| 12:11 | Autoscaler does nothing: CPU 38%, the pods are waiting, not working |
| 12:13 | Postgres ruled out: CPU 13%, no slow query, but 55–60 sessions "idle in transaction" |
| 12:16 | jstack: all 10 connection holders are blocked in `PayGateClient.charge`, called from inside `TransactionTemplate.execute` |
| 12:41 | PayGate recovers; pool drains within seconds, errors stop |
| 12:44 | Alert resolves |
| +1 day | Fix deployed: the provider call moved out of the transaction |

## Root cause

`CheckoutService.checkout` wrapped the whole flow (reserve stock, insert order, **charge the card**, record the result) in one `tx.execute(...)`. A transaction pins one connection from start to commit, so each checkout held a connection for "a few ms of SQL + the provider's latency".

Pool throughput is `connections / hold time`. At 150 ms: 10 / 0.165 s ≈ 60 checkouts/s per pod, comfortably above the ~30/s peak. At 600 ms: 10 / 0.615 s ≈ 16/s, below the load, so a queue built up, and once a request waited 1000 ms Hikari threw. The database never saw the load: the connections were "idle in transaction", borrowed but not running SQL.

## Fix

Never hold a connection across network I/O. Split the checkout into two short transactions with the provider call in between:

```java
Order order = tx.execute(() -> {           // ~5 ms
    if (!inventory.reserve(sku, qty)) throw new OutOfStockException(sku);
    return orders.insertPending(customerId, sku, qty, amount);
});
PaymentResult payment = payments.charge(order.id(), customerId, order.amountCents()); // no connection held
return tx.execute(() -> {                  // ~5 ms
    if (payment.approved()) { orders.markPaid(order.id(), payment.reference()); return paid(order); }
    inventory.release(sku, qty);
    orders.markPaymentFailed(order.id());
    return failed(order);
});
```

The new state PENDING_PAYMENT is visible between the two transactions. If the pod dies after charging, a reconciliation job settles PENDING_PAYMENT orders older than 5 minutes from PayGate's records (idempotent on the order id).

Why not the quick fixes: a bigger pool only moves the threshold (60 → 120 connections would exceed Postgres' 100 slots); a longer connection timeout turns 503s into 5-second hangs and exhausts Tomcat threads next; retrying on pool timeout multiplies the queue.

## Prevention

- Rule in code review and an ArchUnit test: no `PaymentClient` / `RestClient` / `HttpClient` calls inside `@Transactional` or `TransactionTemplate`.
- Alert on Hikari `pending > 0 for 1m` and on Postgres `idle in transaction > 500 ms`: both showed the design flaw weeks before the incident (about 25 sessions idle in transaction on a normal day).
- Set `idle_in_transaction_session_timeout` on the checkout role, and an explicit PayGate client timeout (800 ms) with a circuit breaker.
- Load test checkout with a slow provider stub (600 ms, 2 s) before peak events.

## Interview: "Tell me about an incident you handled"

**Situation**: Black Friday, our checkout started returning 503 for almost 40% of orders while the payment provider was slow. **Task**: I was on call; stop the bleeding, then find why a slow third party took us down. **Action**: The dashboards ruled out the database (13% CPU, no slow queries) but showed 60 sessions idle in transaction and a pool with 20 waiting threads. A thread dump showed every connection holder blocked in the HTTP call to the provider, inside our transaction. Mitigation came from the provider recovering; the fix split checkout into two short transactions with the call in between, plus a PENDING_PAYMENT state and a reconciliation job. **Result**: in the next peak the provider slowed again to 900 ms and our error rate stayed under 0.1%; we added an ArchUnit rule and pool/idle-in-transaction alerts.

## What interviewers ask next

- *Why not just raise the pool size?* Throughput is connections / hold time; the hold time was the bug. More connections per pod also multiply across pods and hit `max_connections`.
- *What if the pod crashes between charging and recording the result?* The order stays PENDING_PAYMENT; a reconciliation job asks the provider by order id (idempotency key) and settles it.
- *How would you have caught it earlier?* `idle in transaction` sessions and Hikari pending were non-zero on normal days; alerting on them, plus a load test with a slow provider stub.
- *Why not make the payment asynchronous?* Possible (outbox + webhook), but it changes the API contract (the app expects a final status). Two short transactions keep the contract and fix the resource problem.
