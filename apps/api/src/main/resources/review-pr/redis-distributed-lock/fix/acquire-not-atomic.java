private boolean tryAcquire(String key, String token, Duration lease) {
    // SET key token NX PX <lease>: check and set in one atomic command
    Boolean acquired = redis.opsForValue().setIfAbsent(key, token, lease);
    if (Boolean.TRUE.equals(acquired)) {
        log.debug("Acquired lock {} for {}", key, lease);
        return true;
    }
    return false;
}
