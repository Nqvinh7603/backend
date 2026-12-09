# A checked exception commits a half-done transaction

`WalletFrozenException` extends `Exception`, so it is checked. By default `@Transactional` rolls back only on `RuntimeException` and `Error`; when a checked exception escapes, Spring commits. In `approve`, `refund.approve(adminId)` has already set the status to `APPROVED`, then `credit` throws because the wallet is frozen. `catch (RuntimeException e)` does not catch it, so no `FAILED` audit row either. The transaction commits: the refund is recorded as approved, the customer gets no money, and the admin sees 409 and assumes nothing happened. Approving again fails because the refund is no longer `PENDING`.

Fix: make `WalletFrozenException` extend `RuntimeException`, or declare `@Transactional(rollbackFor = WalletFrozenException.class)` on `approve`. Better still, check for a frozen wallet before changing the refund's status.
