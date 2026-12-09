Suppliers send their catalogue as CSV, up to 100,000 rows per file. This PR adds a service that imports the file into the `supplier_product` table (created in migration V57); the admin upload screen will call it in a follow-up PR.

**Changes**
- `SupplierProduct` entity and `SupplierProductRepository` for the new table.
- `SupplierImportService` streams the file instead of loading it into memory. SKUs that already exist in the DB or repeat within the file are skipped and counted in `skipped`.
- The whole file runs in one transaction: a failure halfway leaves no partial data behind.
- Enabled JDBC batching (`batch_size: 500`, `order_inserts`) for fast inserts.

**Testing**
- 2,000-row file locally: imported in 3 seconds, row count in the DB matches.
- File with duplicate SKUs: duplicates are counted in `skipped`, no unique constraint error.
