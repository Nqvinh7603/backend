// StockRepository: one statement, rows locked in SKU order
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select s from Stock s where s.sku in :skus order by s.sku")
List<Stock> findAllBySkuForUpdate(@Param("skus") Collection<String> skus);

// CheckoutService.checkout
Map<String, Integer> quantities = new TreeMap<>(); // sorted by SKU, duplicate lines merged
request.lines().forEach(line -> quantities.merge(line.sku(), line.quantity(), Integer::sum));
List<Stock> stocks = stockRepository.findAllBySkuForUpdate(quantities.keySet());
if (stocks.size() != quantities.size()) {
    throw new UnknownSkuException(String.join(",", quantities.keySet()));
}
for (Stock stock : stocks) {
    int quantity = quantities.get(stock.getSku());
    if (stock.getAvailable() < quantity) {
        throw new OutOfStockException(stock.getSku(), quantity, stock.getAvailable());
    }
    stock.reserve(quantity);
    order.addLine(stock.getSku(), quantity, stock.getUnitPrice());
}
