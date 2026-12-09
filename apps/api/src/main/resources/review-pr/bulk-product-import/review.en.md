**Request changes.** The import works for the 2,000-row test file, but at the stated 100,000 rows it becomes a minutes-long transaction whose cost grows quadratically, and the batching it relies on is not actually on.

**Blocking**
- `SupplierImportService.java:26` and `:44`: one transaction for the whole file with no `flush()`/`clear()`; 100,000 managed entities, an auto-flush dirty-checking all of them before every query, one connection held for minutes.

**Should fix**
- `SupplierImportService.java:40`: one `existsBy...` SELECT per row; load the supplier's SKUs once or use `ON CONFLICT DO NOTHING`.
- `SupplierProduct.java:18`: `IDENTITY` disables JDBC batching, so `batch_size: 500` (`application.yml:13`) does nothing; switch to a pooled sequence.

**What's good**
- The file is streamed line by line, never loaded whole, and duplicates within the file are caught with a `Set`.
- The unique constraint on `(supplier_id, sku)` backs the duplicate check at the database level.

**Tests to add**
- Import a generated 100,000-row file against Testcontainers Postgres with Hibernate statistics on: assert the statement count is about rows / 500 and the run finishes within a time budget.
