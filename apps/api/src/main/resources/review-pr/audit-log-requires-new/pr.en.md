Reconciliation needs an audit log of every refund approval, including failed ones. This PR writes that audit, takes back the order's loyalty points on refund, and blocks refunds into frozen wallets.

**Changes**
- `RefundService.approve` writes `refund_audit` with outcome `APPROVED` or `FAILED` (with the reason).
- `audit` runs with `REQUIRES_NEW`: its own transaction, so the `FAILED` row survives when the refund rolls back.
- `LoyaltyService.revokePoints` takes back the order's points. If they are already spent we log a warning and continue: points must not block a refund.
- `WalletService.credit` throws `WalletFrozenException` (checked, so callers must handle it) for frozen wallets; the controller returns 409.

**Testing**
- Approving a valid refund credits the wallet, removes the points and writes one `APPROVED` audit row.
- Approving an already approved refund returns 409 and writes a `FAILED` audit row.
