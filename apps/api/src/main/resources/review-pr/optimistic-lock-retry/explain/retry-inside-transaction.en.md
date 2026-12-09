# The retry runs inside a transaction that is already broken

The whole loop sits in one `@Transactional`. The first `saveAndFlush` hits a version conflict: the transaction becomes rollback-only, and the stale voucher (version 5) stays in the persistence context. The next `findById` returns the same cached object, so every retry sends `where version = 5` and fails. Each attempt also runs `redeemOne()` on that object: with 800 uses left, the request sends 800 failing UPDATEs, then throws `VoucherExhaustedException`. The user gets 409 "no redemptions left" while the voucher still has 800 uses.

Fix: one new transaction per attempt. Put the retry outside (a non-`@Transactional` method using `TransactionTemplate`), at most 3 attempts. For a counter this hot, prefer `update voucher set remaining = remaining - 1 where id = ? and remaining > 0`: no retry needed.
