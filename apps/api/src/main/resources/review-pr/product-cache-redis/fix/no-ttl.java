private static final Duration TTL = Duration.ofMinutes(10);

private Duration ttlWithJitter() {
    // Spread expiries so a batch of keys written together does not expire together.
    return TTL.plusSeconds(ThreadLocalRandom.current().nextInt(0, 60));
}

redis.opsForValue().set(key, toJson(detail), ttlWithJitter());
