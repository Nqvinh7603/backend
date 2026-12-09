// Immutable and thread-safe: fine as a shared constant.
private static final DateTimeFormatter DATE_FORMAT =
        DateTimeFormatter.ofPattern("dd/MM/yyyy").withZone(ZONE);

private ExportRow toRow(Invoice invoice, BigDecimal rate) {
    BigDecimal amountVnd = invoice.getAmount().multiply(rate).setScale(0, RoundingMode.HALF_UP);
    String issuedOn = DATE_FORMAT.format(invoice.getIssuedAt().toInstant());
    return new ExportRow(invoice.getNumber(), issuedOn, invoice.getCurrency(), invoice.getAmount(), amountVnd);
}
