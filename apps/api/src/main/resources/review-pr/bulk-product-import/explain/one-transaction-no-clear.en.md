# The whole file runs in one transaction that is never cleared

`@Transactional` wraps all 100,000 rows and nothing calls `flush()` or `clear()`. Every saved `SupplierProduct` stays managed in the persistence context, with its snapshot, until commit, so heap use grows with the file instead of staying flat. Worse, each `existsBy...` query triggers an auto-flush that dirty-checks every managed entity: row 80,000 checks 79,999 entities, so the import slows down quadratically. Meanwhile one connection and one transaction stay open for many minutes, and one bad row at line 99,000 rolls back everything.

Fix: process the file in chunks of 500 to 1,000 rows, each in its own transaction (a `REQUIRES_NEW` method on another bean, or `TransactionTemplate`), and call `flush()` and `clear()` after each chunk. Report bad rows back instead of failing the whole file.
