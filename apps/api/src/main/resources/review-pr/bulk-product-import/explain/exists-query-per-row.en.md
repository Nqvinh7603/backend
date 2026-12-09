# One SELECT per CSV row to detect duplicates

`existsBySupplierIdAndSku` runs once per row: 100,000 rows means 100,000 extra round trips to Postgres on top of the inserts. At 0.5 ms per round trip that is close to a minute spent only on duplicate checks, and it grows linearly with the file. It is the N+1 pattern, just driven by a file instead of a collection.

Fix: load the supplier's existing SKUs once (`select sku from supplier_product where supplier_id = ?`) into a `Set<String>` and check in memory; for very large catalogues, query per chunk with `sku in (...)`. Or let the database decide: `INSERT ... ON CONFLICT (supplier_id, sku) DO NOTHING`, backed by the unique constraint the table already has.
