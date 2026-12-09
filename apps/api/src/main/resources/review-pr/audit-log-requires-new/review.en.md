**Request changes**: the audit log, the point of this PR, loses exactly the failed attempts, and two new error paths commit or roll back the opposite way from what was intended.

**Blocking**
- `RefundService.java:45`, `:51`: `audit` is called through `this`, so `REQUIRES_NEW` is ignored; the `FAILED` row rolls back with the refund.
- `WalletService.java:27`, `RefundService.java:32`: `WalletFrozenException` is checked, so Spring commits; the refund becomes `APPROVED` and the wallet is never credited.

**Should fix**
- `RefundService.java:40` and `LoyaltyService.java:35`: the exception already crossed `LoyaltyService`'s `@Transactional` proxy, so the transaction is rollback-only; catching it still ends in `UnexpectedRollbackException` at commit.

**What's good**
- `revokePoints` ignores orders that earned no points instead of throwing, and "change status, credit wallet, revoke points" sits in one transaction.

**Tests to add**
- An integration test without `@Transactional` on the test: approve an already approved refund, and after the request exactly one `FAILED` row remains.
- Frozen wallet: the refund stays `PENDING`; customer already spent the points: the refund still gets approved.
