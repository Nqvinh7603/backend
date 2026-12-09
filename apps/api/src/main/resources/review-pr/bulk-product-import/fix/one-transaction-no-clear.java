// SupplierImportService: no transaction here; each chunk of 1,000 rows commits on its own.
public ImportResult importCsv(long supplierId, InputStream csv) throws IOException {
    Set<String> known = new HashSet<>(repository.findSkusBySupplierId(supplierId));
    List<CsvRow> chunk = new ArrayList<>(CHUNK);
    ImportResult total = new ImportResult(0, 0);
    try (BufferedReader reader = new BufferedReader(new InputStreamReader(csv, StandardCharsets.UTF_8))) {
        reader.readLine();
        for (String line; (line = reader.readLine()) != null; ) {
            if (!line.isBlank()) chunk.add(CsvRow.parse(line));
            if (chunk.size() == CHUNK) {
                total = total.plus(chunkWriter.write(supplierId, chunk, known));
                chunk.clear();
            }
        }
    }
    return chunk.isEmpty() ? total : total.plus(chunkWriter.write(supplierId, chunk, known));
}

// SupplierChunkWriter, a separate bean so the transactional proxy applies.
@Transactional(propagation = Propagation.REQUIRES_NEW)
public ImportResult write(long supplierId, List<CsvRow> rows, Set<String> known) {
    List<CsvRow> fresh = rows.stream().filter(r -> known.add(r.sku())).toList();
    for (CsvRow row : fresh) {
        em.persist(new SupplierProduct(supplierId, row.sku(), row.name(), row.price()));
    }
    em.flush();
    em.clear(); // the persistence context never holds more than one chunk
    return new ImportResult(fresh.size(), rows.size() - fresh.size());
}
