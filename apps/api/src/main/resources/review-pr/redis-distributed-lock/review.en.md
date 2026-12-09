**Request changes.** The lock does not give mutual exclusion: the very first cron run on 3 pods can pay one merchant three times.

**Blocking**
- `RedisLock.java:49` and `:52`: `GET` then `SET` is check-then-act; pods that fire at the same second all win. Use one `SET NX PX` (`setIfAbsent`).
- `PayoutService.java:11`: a 10 s lease around a bank call with a 30 s timeout; the lock expires mid-transfer and a late pod pays the same balance again.

**Should fix**
- `RedisLock.java:58`: `DEL` without comparing the token deletes another holder's lock after any expiry; compare and delete in a Lua script.

**What's good**
- Random token per holder, a lease on every lock and release in `finally`: the right building blocks, just not wired together.
- The scheduler isolates failures per merchant, so one bad account does not stop the run.

**Tests to add**
- Two threads (or two app instances) calling `withLock` on the same key through a `CountDownLatch` start gate, against a real Redis in Testcontainers: exactly one may run the block.
- A test where the work outlives the lease and checks that the second holder's key survives the first holder's release.
