package com.example.supplier;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SupplierImportService {

    private static final Logger log = LoggerFactory.getLogger(SupplierImportService.class);

    private final SupplierProductRepository repository;

    public SupplierImportService(SupplierProductRepository repository) {
        this.repository = repository;
    }

    @Transactional //#one-transaction-no-clear
    public ImportResult importCsv(long supplierId, InputStream csv) throws IOException {
        Set<String> seenInFile = new HashSet<>(); //#ok-1
        int imported = 0;
        int skipped = 0;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(csv, StandardCharsets.UTF_8))) {
            reader.readLine(); // header: sku,name,price //#ok-2
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.isBlank()) {
                    continue;
                }
                CsvRow row = CsvRow.parse(line);
                if (!seenInFile.add(row.sku())
                        || repository.existsBySupplierIdAndSku(supplierId, row.sku())) { //#exists-query-per-row
                    skipped++;
                    continue;
                }
                repository.save(new SupplierProduct(supplierId, row.sku(), row.name(), row.price())); //#one-transaction-no-clear
                imported++;
            }
        }
        log.info("Supplier {} import done: {} imported, {} skipped", supplierId, imported, skipped);
        return new ImportResult(imported, skipped);
    }
}
