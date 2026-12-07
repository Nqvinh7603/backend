# The two saves are not in one transaction

`transfer` has no `@Transactional`. Each repository call runs in its own `SimpleJpaRepository` transaction: `save(from)` commits the debit at once, before `credit` and `save(to)` run. A failure in between (lost DB connection, timeout, the pod killed during a deploy) leaves the sender debited and the receiver never credited. The application breaks the A in ACID.

Fix: put `@Transactional` on `transfer` so both changes commit or roll back together. Inside the transaction, dirty checking flushes the entities, so the `save` calls are unnecessary. With concurrent transfers, lock both wallets in id order (`PESSIMISTIC_WRITE`) to avoid lost updates and deadlocks.
