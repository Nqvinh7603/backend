package org.springframework.data.redis.core;

import java.time.Duration;

/** Compile-only stub of Spring Data Redis. */
public interface ValueOperations<K, V> {

    V get(Object key);

    void set(K key, V value);

    void set(K key, V value, Duration timeout);

    Boolean setIfAbsent(K key, V value, Duration timeout);
}
