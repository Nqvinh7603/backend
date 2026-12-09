# Unbounded retry with no backoff

`while (true)` has no attempt limit and no pause. Here, together with the retry inside the transaction, one conflict turns into hundreds of failing UPDATEs. Even with the retry moved outside, 1,000 users fighting over one voucher row and retrying immediately collide again on the next round: DB queries multiply exactly at peak load, and an unlucky request tries hundreds of times after its client has given up.

Fix: cap the attempts (3–5), wait with exponential backoff and jitter (20 ms, 40 ms, 80 ms plus a random part), and return 409 or 503 when they run out so the client retries later. Spring Framework 7's `@Retryable` supports an attempt limit, delay, multiplier and jitter, on a bean outside the transaction.
