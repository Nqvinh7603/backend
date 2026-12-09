public List<ExportRow> exportMonth(YearMonth month) {
    List<Invoice> invoices = invoiceRepository.findIssuedBetween(from(month), from(month.plusMonths(1)));

    // One FX lookup per (currency, day) instead of per invoice, on a dedicated bounded
    // executor (not the common pool), each with a timeout.
    Map<RateKey, CompletableFuture<BigDecimal>> rates = new HashMap<>();
    for (Invoice invoice : invoices) {
        rates.computeIfAbsent(RateKey.of(invoice, ZONE), key -> CompletableFuture
                .supplyAsync(() -> fxRateClient.rateToVnd(key.currency(), key.day()), fxExecutor)
                .orTimeout(5, TimeUnit.SECONDS));
    }
    CompletableFuture.allOf(rates.values().toArray(CompletableFuture[]::new)).join();

    return invoices.stream()
            .map(invoice -> toRow(invoice, rates.get(RateKey.of(invoice, ZONE)).join()))
            .toList();
}
