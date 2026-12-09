package com.example.export;

import java.math.BigDecimal;

public record ExportRow(
        String invoiceNumber,
        String issuedOn,
        String currency,
        BigDecimal amount,
        BigDecimal amountVnd) {
}
