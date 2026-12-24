package com.example.payout;

import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.stereotype.Component;

/**
 * Cluster-wide mutex backed by Redis: for a given name, only one replica runs the guarded block.
 * The lease makes sure a crashed replica cannot keep the lock forever.
 */
@Component
public class RedisLock {

    private static final Logger log = LoggerFactory.getLogger(RedisLock.class);
    private static final String KEY_PREFIX = "lock:";

    private final StringRedisTemplate redis;

    public RedisLock(StringRedisTemplate redis) {
        this.redis = redis;
    }

    /**
     * Runs {@code work} while holding the lock {@code name}.
     * Returns empty without running it when another replica holds the lock.
     */
    public <T> Optional<T> withLock(String name, Duration lease, Supplier<T> work) {
        String key = KEY_PREFIX + name;
        String token = UUID.randomUUID().toString();
        if (!tryAcquire(key, token, lease)) { //#ok-1
            log.debug("Lock {} is held by another instance, skipping", key); //#ok-1
            return Optional.empty(); //#ok-1
        } //#ok-1
        try {
            return Optional.of(work.get());
        } finally {
            release(key); //#+release-not-owner
        }
    }

    private boolean tryAcquire(String key, String token, Duration lease) {
        ValueOperations<String, String> ops = redis.opsForValue();
        if (ops.get(key) != null) { //#acquire-not-atomic
            return false;
        }
        ops.set(key, token, lease); //#acquire-not-atomic
        log.debug("Acquired lock {} for {}", key, lease);
        return true;
    }

    private void release(String key) {
        redis.delete(key); //#release-not-owner
        log.debug("Released lock {}", key);
    }
}
