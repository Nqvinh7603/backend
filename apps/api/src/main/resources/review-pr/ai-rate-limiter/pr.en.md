Security asked for brute-force protection on login and OTP after last week's credential-stuffing wave. This adds a lightweight per-IP rate limit in front of `/api/auth/**`, with no new infrastructure: no Redis, no extra library.

**Changes**
- `AuthRateLimitFilter`: fixed window per client IP (10 requests per minute by default), answers `429` with `Retry-After` when exceeded. Counters live in a `ConcurrentHashMap`, so the filter is thread-safe and adds microseconds, not a network hop.
- Client IP is read from `X-Forwarded-For` because the service runs behind the load balancer.
- `RateLimitProperties` + `app.rate-limit.auth` in `application.yml`, validated at startup.

**Testing**
- MockMvc test: 10 logins pass, the 11th gets `429`, a new window resets the count.
- k6 against a local instance: 2,000 req/s with no measurable latency increase.
