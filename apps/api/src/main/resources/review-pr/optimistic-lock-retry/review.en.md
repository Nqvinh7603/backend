**Request changes**: `@Version` is the right direction, but the retry loop lives in the same transaction, so a conflicting request can never succeed: it burns hundreds of failing UPDATEs, then answers 409 "exhausted" for a voucher that still has uses.

**Blocking**
- `VoucherService.java:33`, `:39`: retry inside the same `@Transactional`; `findById` returns the stale entity from the persistence context and the transaction is rollback-only, so no attempt can ever succeed.

**Should fix**
- `VoucherService.java:31`: `while (true)` has no attempt limit and no backoff; under load the retries hammer the very row being fought over.
- `VoucherService.java:28` and `V31__voucher_version_and_redemption_index.sql:5`: check "already redeemed", then insert, with a non-unique index; a double tap redeems twice.

**What's good**
- `@Version` on `Voucher` does stop the original lost update, the controller maps business errors to 409/404 with `ProblemDetail`, and the `version` column uses a constant default, so no table rewrite.

**Tests to add**
- An integration test without `@Transactional` on the test: 50 threads redeem a voucher with 10 uses left; every request finishes within seconds, exactly 10 succeed, `remaining = 0`.
- Two concurrent requests from the same user: only one `voucher_redemption` row.
