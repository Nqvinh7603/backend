Payouts now run automatically every 5 minutes. The service runs on 3 replicas, so the old `synchronized` on `payOut` no longer prevents two pods from paying the same merchant; this PR replaces it with a cluster-wide Redis lock.

**Changes**
- `RedisLock`: small reusable mutex on Redis. Each holder gets a random token and a lease, so a crashed pod never keeps the lock forever.
- `PayoutService.payOut`: wraps the payout in `withLock("payout:<merchantId>")`; a merchant already being paid by another pod is reported as `SKIPPED`.
- `PayoutScheduler`: every 5 minutes, pays every merchant with an available balance; one failing merchant does not stop the run.

**Testing**
- Ran 3 instances locally against one Redis with 200 merchants: every merchant paid once, the other pods logged `SKIPPED`.
- Killed a pod mid-run: its lock expired after the lease and the next run picked the merchant up.
