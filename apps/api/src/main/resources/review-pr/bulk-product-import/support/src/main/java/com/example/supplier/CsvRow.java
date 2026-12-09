package com.example.supplier;

import java.math.BigDecimal;

/** Parses one RFC 4180 line: sku,name,price. */
public record CsvRow(String sku, String name, BigDecimal price) {

    public static CsvRow parse(String line) {
        throw new UnsupportedOperationException("support stub");
    }
}
