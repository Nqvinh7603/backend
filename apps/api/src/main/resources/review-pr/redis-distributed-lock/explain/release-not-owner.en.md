# Releasing deletes the key without checking who owns it

`release` runs `DEL lock:payout:42` whatever value is stored there; the random token is written on acquire and never compared. Timeline: pod B holds the lock, its lease expires while the bank call is still running, pod A takes the lock and starts paying. B finishes and deletes A's key, so pod C can now take the lock while A is still inside. Every expiry (slow bank, long GC pause) turns into one more concurrent payout.

Fix: pass the token to `release` and delete only when the value still equals it, in one atomic step with a Lua script: `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`. A `GET` followed by `DEL` in Java has the same race as the acquire.
