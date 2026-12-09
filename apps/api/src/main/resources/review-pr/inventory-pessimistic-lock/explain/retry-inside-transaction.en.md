# Retrying a lock failure inside the same transaction cannot work

`lockStock` catches `PessimisticLockingFailureException` and runs the query again, but the transaction it runs in is already dead. On a deadlock PostgreSQL aborts the transaction, MySQL rolls the victim back completely, and Hibernate marks it rollback-only. On PostgreSQL the retry fails with `current transaction is aborted, commands ignored until end of transaction block`; elsewhere the commit fails. The locks and reservations of the earlier lines are gone either way, so the user still gets an error, only later and after misleading "retrying" logs.

Fix: remove the inner loop. Retry from outside the transaction: catch the exception around the call to the `@Transactional` method, in another bean, and rerun the whole checkout in a fresh transaction, 2 or 3 times with a short random backoff.
