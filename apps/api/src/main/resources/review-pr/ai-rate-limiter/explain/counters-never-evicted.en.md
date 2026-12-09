# Counters are never removed, so the map only grows

Every new key gets an entry that stays forever: an expired window is overwritten only when the same IP comes back. Real traffic adds tens of thousands of IPs a day; with the spoofable header an attacker adds one entry per request, so a million requests leave about a million entries (on the order of 100 MB) on the heap until the pod dies with `OutOfMemoryError`. The limit is also per JVM: with 4 replicas a client really gets 4 times the configured limit.

Fix: keep counters in a store that expires them. Inside one JVM, a Caffeine cache with `expireAfterWrite(window)` and a `maximumSize`. For a limit shared by all replicas, a Redis counter (`INCR` plus `EXPIRE` in a Lua script) or Bucket4j with a Redis backend.
