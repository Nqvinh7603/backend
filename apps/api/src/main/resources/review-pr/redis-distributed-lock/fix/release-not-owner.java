private static final RedisScript<Long> RELEASE = new DefaultRedisScript<>("""
        if redis.call('get', KEYS[1]) == ARGV[1] then
            return redis.call('del', KEYS[1])
        end
        return 0
        """, Long.class);

// withLock: finally { release(key, token); }
private void release(String key, String token) {
    // Compare and delete in one step: never removes a lock that another replica now holds
    Long deleted = redis.execute(RELEASE, List.of(key), token);
    if (deleted == null || deleted == 0) {
        log.warn("Lock {} expired before release; another instance may have run concurrently", key);
    }
}
