# A per-pod cache with no TTL keeps revoked permissions on the other pods

Caffeine lives inside each JVM, and the service runs 3 pods. Even once eviction works, `removeMember` runs on one pod and evicts only that pod's entry; the other two keep Bob's old permissions, and the load balancer sends two thirds of his requests there. The PR also removed `expireAfterWrite`, the only bound on staleness, so those copies never expire. The spec is shared, so `countries` and `plans` lost their 1-hour TTL too.

Fix: keep a TTL on every cache as a safety net, short for security data (for example `expireAfterWrite=60s`), and accept that a revoke takes up to that long; or move `permissions` to a shared cache (Redis) so one evict reaches every pod, or broadcast invalidations (Redis pub/sub, Kafka) to all pods.
