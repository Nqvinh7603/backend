@Transactional
public void updatePrice(long id, BigDecimal newPrice) {
    Product product = productRepository.findById(id)
            .orElseThrow(() -> new ProductNotFoundException(id));
    product.changePrice(newPrice);
    events.publishEvent(new ProductChanged(id));
}

// Runs only once the new price is committed and visible to readers.
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void evict(ProductChanged event) {
    // After commit the transaction cannot roll back any more: never let a Redis error escape here.
    try {
        redis.delete(ProductQueryService.KEY_PREFIX + event.productId());
    } catch (RuntimeException e) {
        log.warn("Cache evict failed for product {}; the TTL bounds the staleness", event.productId(), e);
    }
}
