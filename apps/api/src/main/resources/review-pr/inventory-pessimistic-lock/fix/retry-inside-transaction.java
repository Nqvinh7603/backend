// StockReservationService (@Transactional): no try/catch around the lock query
private Stock lockStock(String sku) {
    return stockRepository.findBySkuForUpdate(sku).orElseThrow(() -> new UnknownSkuException(sku));
}

// Caller in another bean, so every attempt goes through the proxy and gets a new transaction.
// Safe to rerun because the transaction only reserves stock (the payment call is outside it).
public Order reserveWithRetry(long customerId, CheckoutRequest request) {
    for (int attempt = 1; ; attempt++) {
        try {
            return reservations.reserve(customerId, request);
        } catch (PessimisticLockingFailureException e) {
            if (attempt == 3) {
                throw e;
            }
            sleepQuietly(ThreadLocalRandom.current().nextLong(20, 100));
        }
    }
}
