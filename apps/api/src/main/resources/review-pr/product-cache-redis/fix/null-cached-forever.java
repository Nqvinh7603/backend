private static final Duration NOT_FOUND_TTL = Duration.ofSeconds(30);

if (detail == null) {
    // Short-lived negative entry: absorbs repeated misses, never hides a product created later.
    redis.opsForValue().set(key, NOT_FOUND, NOT_FOUND_TTL);
    throw new ProductNotFoundException(id);
}

// ProductAdminService.create(...) also deletes KEY_PREFIX + id after commit.
