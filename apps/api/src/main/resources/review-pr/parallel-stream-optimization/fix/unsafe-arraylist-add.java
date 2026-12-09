public List<ExportRow> exportMonth(YearMonth month) {
    Date from = Date.from(month.atDay(1).atStartOfDay(ZONE).toInstant());
    Date to = Date.from(month.plusMonths(1).atDay(1).atStartOfDay(ZONE).toInstant());
    List<Invoice> invoices = invoiceRepository.findIssuedBetween(from, to);
    // The stream collects the results itself: thread-safe, and toList() keeps the
    // invoice-number order of the source list. No shared mutable list.
    // (Same result with parallelStream(); the parallelism for the FX calls belongs
    // on a dedicated executor, see the common-pool issue.)
    return invoices.stream()
            .map(this::toRow)
            .toList();
}
