// SupplierProductRepository
@Query("select p.sku from SupplierProduct p where p.supplierId = :supplierId")
List<String> findSkusBySupplierId(long supplierId);

// SupplierImportService: one query for the whole file, then in-memory checks.
Set<String> known = new HashSet<>(repository.findSkusBySupplierId(supplierId));
...
CsvRow row = CsvRow.parse(line);
if (!known.add(row.sku())) {   // already in the DB or earlier in this file
    skipped++;
    continue;
}

// Alternative: let Postgres skip duplicates using the unique constraint.
// INSERT INTO supplier_product (id, supplier_id, sku, name, price, imported_at)
// VALUES (...) ON CONFLICT (supplier_id, sku) DO NOTHING
