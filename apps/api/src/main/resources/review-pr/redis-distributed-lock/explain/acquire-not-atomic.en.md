# Checking and taking the lock are two separate commands

`tryAcquire` runs `GET`, and only if the key is empty it runs `SET`. Another replica can run the same two commands in between. At 02:05:00 the cron fires on all 3 pods at once; all three read `null` for `lock:payout:41`, all three `SET` their token and return `true`, and merchant 41 is paid three times. The cron schedule makes this race the normal case, not a rare one.

Fix: take the lock with one atomic command, `SET key token NX PX <lease>`, which is `setIfAbsent(key, token, lease)` in Spring Data Redis. Treat `false` (or `null`) as "held by someone else".
