# Check "already redeemed?", then insert, with no unique constraint

`existsByVoucherIdAndUserId` followed by `save` is check-then-act. A user taps "Redeem" twice, 50 ms apart: requests A and B both run `exists` and both see nothing. A decrements, inserts a redemption and commits. B reaches `findById` after A's commit, so it reads the new voucher version, its update succeeds, and it inserts a second redemption. The user gets the discount twice. `@Version` protects `remaining`, not the one-per-user rule. The `(voucher_id, user_id)` index is not unique, so the database accepts both rows.

Fix: let the database enforce the rule: `CREATE UNIQUE INDEX ... ON voucher_redemption (voucher_id, user_id)`. A duplicate insert throws `DataIntegrityViolationException`, mapped to `AlreadyRedeemedException` (409). Keep the `exists` check for an early, friendly error, but it no longer guarantees correctness.
