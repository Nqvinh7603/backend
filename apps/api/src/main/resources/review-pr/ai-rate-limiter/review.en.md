**Request changes.** The limiter looks right in a sequential test, but an attacker can bypass it two different ways, which defeats the point of the PR.

**Blocking**
- `AuthRateLimitFilter.java:43-48`: `get`, increment, `put` is not atomic; a burst of 50 parallel logins all read the same count and all pass. Use `compute`.
- `AuthRateLimitFilter.java:64`: the first `X-Forwarded-For` value is client-controlled; a random value per request gives a fresh counter every time. Use `getRemoteAddr()`, which `forward-headers-strategy: native` already resolves correctly.

**Should fix**
- `AuthRateLimitFilter.java:26`: entries are never evicted, so the map grows by one entry per new (or spoofed) IP until the heap is full; the limit is also per replica. Use Caffeine with expiry, or Redis for a limit shared by all pods.

**What's good**
- Limits only `/api/auth/` via `getServletPath()` and answers `429` with `Retry-After`.
- Settings are typed and validated at startup instead of `@Value` strings.

**Tests to add**
- 50 threads sending login requests through a `CountDownLatch` start gate against the filter: at most 10 may pass.
- A test that sends 20 requests with a different `X-Forwarded-For` each from one remote address and expects `429` after 10.
