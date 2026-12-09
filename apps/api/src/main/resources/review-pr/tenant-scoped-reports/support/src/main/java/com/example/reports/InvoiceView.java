package com.example.reports;

import java.math.BigDecimal;
import java.time.Instant;

public record InvoiceView(long id, String number, long customerId, BigDecimal amount, Instant issuedAt) {

    public static InvoiceView from(Invoice invoice) {
        return new InvoiceView(invoice.getId(), invoice.getNumber(), invoice.getCustomerId(), invoice.getAmount(),
                invoice.getIssuedAt());
    }
}
