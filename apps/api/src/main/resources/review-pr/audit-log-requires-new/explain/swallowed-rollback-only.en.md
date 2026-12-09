# Catching an exception from another `@Transactional` bean does not save the transaction

`revokePoints` is `@Transactional` on another bean, so it joins `approve`'s transaction. When `InsufficientPointsException` (a `RuntimeException`) leaves the `LoyaltyService` proxy, Spring marks the shared transaction rollback-only, before the `catch` in `approve` even runs. `approve` logs a warning and carries on, but at commit Spring throws `UnexpectedRollbackException`: the refund is not approved, the wallet is not credited, the admin gets a 500. Every customer who already spent the order's points can never be refunded, the opposite of "points must not block a refund".

Fix: do not let an exception cross the transaction boundary for an expected case. Make `revokePoints` return a result instead of throwing (for example, take back whatever points remain and return how many), or put `noRollbackFor = InsufficientPointsException.class` on `revokePoints` itself.
