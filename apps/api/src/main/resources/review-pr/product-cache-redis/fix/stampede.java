// Single-flight per key inside one instance: concurrent misses share one DB load.
private final ConcurrentHashMap<Long, CompletableFuture<Optional<ProductDetail>>> loading = new ConcurrentHashMap<>();

private Optional<ProductDetail> loadOnce(long id) {
    CompletableFuture<Optional<ProductDetail>> mine = new CompletableFuture<>();
    CompletableFuture<Optional<ProductDetail>> running = loading.putIfAbsent(id, mine);
    if (running != null) {
        return running.join();                 // someone else is loading this key
    }
    try {
        Optional<ProductDetail> detail = productRepository.findDetailById(id);
        detail.ifPresent(d -> redis.opsForValue().set(KEY_PREFIX + id, toJson(d), ttlWithJitter()));
        mine.complete(detail);
        return detail;
    } catch (RuntimeException e) {
        mine.completeExceptionally(e);
        throw e;
    } finally {
        loading.remove(id, mine);
    }
}
// Across instances: SET product:detail:{id}:lock NX PX 3000 before loading; losers wait briefly or serve stale.
