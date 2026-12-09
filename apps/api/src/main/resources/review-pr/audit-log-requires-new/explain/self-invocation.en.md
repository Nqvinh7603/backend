# `REQUIRES_NEW` is ignored because the call goes through `this`

`@Transactional` only works when the call goes through Spring's proxy. `approve` calls `audit(...)`, that is `this.audit(...)`, a direct call that skips the proxy, so `REQUIRES_NEW` never applies and `save` runs in `approve`'s transaction. An admin approves an already approved refund: `refund.approve` throws, the `FAILED` row is inserted, `throw e`, and the rollback removes the audit row too. The audit table keeps only successes, the opposite of what reconciliation needs.

Fix: move `audit` to a separate bean (`RefundAuditWriter`) so the call goes through a proxy. Use `REQUIRES_NEW` only for `FAILED`; write `APPROVED` in the main transaction so it commits with the refund. `REQUIRES_NEW` needs a second connection while the first is held, so size the pool for it.
