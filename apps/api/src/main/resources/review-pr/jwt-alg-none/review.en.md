**Request changes.** As written, anyone can forge an admin token without the secret, and no token ever expires; hand-rolled JWT verification needs a much stricter bar than this.

**Blocking**
- `JwtService.java:49` and `:64`: the algorithm comes from the token's header and `"none"` maps to an empty signature, so an unsigned token with `"roles":["ADMIN"]` is accepted.
- `JwtService.java:35` and `:54`: `exp` is issued in milliseconds and checked against epoch seconds, so the expiry check can never fail.

**Should fix**
- `JwtService.java:101`: signature compared with `String.equals`; use `MessageDigest.isEqual` for a constant-time check.

**What's good**
- `split("\\.", -1)`, base64 and JSON errors all end as `InvalidTokenException`, so malformed input gives a 401, not a 500.
- The filter is created inside `SecurityConfig` rather than declared as a bean, so it is not registered a second time as a servlet filter, and with HTTP Basic gone an explicit entry point keeps unauthenticated calls at 401 instead of Spring's default 403.

**Tests to add**
- Hand-craft a token with `{"alg":"none"}` and an empty signature: expect 401.
- Issue a token with a fixed `Clock`, move the clock 16 minutes ahead, expect `InvalidTokenException`.
