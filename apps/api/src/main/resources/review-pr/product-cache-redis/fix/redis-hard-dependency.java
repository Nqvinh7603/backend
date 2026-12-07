private Optional<String> cacheGet(String key) {
    try {
        return Optional.ofNullable(redis.opsForValue().get(key));
    } catch (RuntimeException e) {          // RedisConnectionFailureException, QueryTimeoutException...
        log.warn("Redis read failed for {}, serving from DB", key, e);
        cacheErrors.increment();
        return Optional.empty();           // fail open: behave like a miss
    }
}

private void cachePut(String key, String value, Duration ttl) {
    try {
        redis.opsForValue().set(key, value, ttl);
    } catch (RuntimeException e) {
        log.warn("Redis write failed for {}", key, e);
        cacheErrors.increment();           // the response is still served
    }
}

// application.yml: spring.data.redis.timeout: 200ms
