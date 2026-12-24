package com.example.export;

import java.math.BigDecimal;

public record ExportRow(
        String invoiceNumber,
        String issuedOn,
        String currency,
        BigDecimal amount,
        BigDecimal amountVnd) {

    static final String CSV_HEADER = "invoice_number,issued_on,currency,amount,amount_vnd";

    /**
     * Invoice numbers (INV-2026-000123), dd/MM/yyyy dates and ISO currency codes never contain
     * commas, quotes or line breaks, so the fields need no CSV escaping.
     */
    public String toCsvLine() { //#ok-4
        return String.join(",", invoiceNumber, issuedOn, currency, //#ok-4
                amount.toPlainString(), amountVnd.toPlainString()); //#ok-4
    } //#ok-4
}
