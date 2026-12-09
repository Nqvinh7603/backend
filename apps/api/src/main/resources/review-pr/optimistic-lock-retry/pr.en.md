During the 11.11 flash sale, voucher `SALE50` (1,000 uses) was redeemed 1,037 times: two requests read the same `remaining` and overwrote each other. This PR adds optimistic locking and retries automatically on conflict, so users never see an error. It also enforces one redemption per user.

**Changes**
- `Voucher` gets a `@Version` column; an update based on a stale version fails instead of overwriting `remaining`.
- `VoucherService.redeem` catches `ObjectOptimisticLockingFailureException` and tries again with fresh data until it succeeds or the voucher runs out.
- Checks whether the user already redeemed the voucher before decrementing.
- `VoucherController`: `POST /api/vouchers/{id}/redemptions` so the app can redeem directly (before, only checkout called it); exhausted or already redeemed returns 409.
- V31: adds the `version` column and an index on `(voucher_id, user_id)` for that check.

**Testing**
- Unit test: a voucher with 1 use left throws `VoucherExhaustedException` on the second redemption; a second redemption by the same user throws `AlreadyRedeemedException`.
- `@Version` test: updating the same voucher from two `EntityManager`s makes the second flush throw `OptimisticLockException`.
