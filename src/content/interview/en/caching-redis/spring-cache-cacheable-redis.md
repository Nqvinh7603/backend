---
title: "Caching in Spring Boot with Redis: how does @Cacheable work, and where is cache-aside in it?"
level: mid
access: pro
order: 140
subtopic: cache-basics
tags: [spring-cache, redis, cacheable, cache-aside]
posts: [cache-aside-va-invalidation, redis-cau-truc-du-lieu-thuc-te]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, spring-jdk-dynamic-proxy-vs-cglib, cache-avalanche-breakdown]
---

## Short answer

`@EnableCaching` makes Spring wrap beans in an **AOP proxy**. When a method annotated `@Cacheable("products")` is called, the proxy computes a **key** from the arguments and asks the `CacheManager`; on a **hit** it returns at once **without running the method**; on a **miss** it runs the method and stores the result. That is **cache-aside** done by the framework. `@CacheEvict` deletes the key on writes, `@CachePut` always runs the method and overwrites. With `spring-boot-starter-data-redis`, Boot creates a **`RedisCacheManager`** for you.

## 1. The minimal code?

```java
@Service
class ProductService {
    @Cacheable(cacheNames = "products", key = "#id")
    public ProductDto find(long id) { return repo.findById(id).map(ProductDto::from).orElseThrow(); }

    @CacheEvict(cacheNames = "products", key = "#cmd.id")
    @Transactional
    public void update(UpdateProduct cmd) { /* write to the DB */ }
}
// find(1) first call: queries the DB, writes Redis key "products::1"
// find(1) second call: served from Redis, the method doesn't run
```

```yaml
spring.cache.redis.time-to-live: 10m      # default: never expires
spring.cache.redis.cache-null-values: false
```

## 2. Why does `@Cacheable` "not work"?

- **Self-invocation**: calling `this.find(id)` inside the same class goes straight to the object, **not through the proxy**.
- The method is **not public**, or the bean wasn't created by Spring (`new ProductService()`).
- **The key differs** every time: the argument is an object without `equals`/`hashCode`, or no `key` was given on a method with several parameters.
- `@EnableCaching` is missing.

## 3. Which traps come with Redis?

| Trap | Consequence | Fix |
|---|---|---|
| No TTL | Stale data lives forever if an evict is missed | `time-to-live`, or a TTL per cache |
| JDK serializer by default | Changing the class breaks reads, unreadable in `redis-cli` | A typed JSON serializer |
| Caching **JPA entities** | Lazy proxies, session-bound | Cache DTOs |
| `@CacheEvict` on a `@Transactional` method | Depending on proxy order, it may delete **before commit**: a reader reloads the old value | `transactionAware()` on the `RedisCacheManager`, or evict after commit |
| `sync = true` | Locks **within one JVM** only | Several pods still load together; use a distributed lock if loading is very expensive |

## Summary

- `@Cacheable` = cache-aside through a proxy: on a hit the method doesn't run.
- `@CacheEvict` on writes, `@CachePut` when you need to overwrite.
- Self-invocation and non-public methods disable caching.
- Always set a TTL, cache DTOs, use a JSON serializer.
- Evict after commit, not inside the transaction.

## Follow-up questions

- **Two-level Caffeine + Redis cache?** Not built in; write a composite `CacheManager` or use a library, and invalidate local caches via pub/sub.
- **Does `@Cacheable` throw when Redis is down?** Yes, by default a cache error fails the request; configure a `CacheErrorHandler` to log and fall through to the DB.
- **Trap:** "`@Cacheable` also handles invalidation." It only reads and writes; deleting on data change is your job.

::::deep[Per-cache TTL and serializer (Spring Boot 4, Jackson 3)]
```java
@Bean
RedisCacheManagerBuilderCustomizer productCache() {
    var cfg = RedisCacheConfiguration.defaultCacheConfig()
        .entryTtl(Duration.ofMinutes(10))
        .disableCachingNullValues()
        .serializeValuesWith(SerializationPair.fromSerializer(
            new JacksonJsonRedisSerializer<>(ProductDto.class)));   // JSON, typed
    return builder -> builder.withCacheConfiguration("products", cfg);
}

@Bean
CachingConfigurer cacheErrors() {
    return new CachingConfigurer() {
        @Override public CacheErrorHandler errorHandler() { return new LoggingCacheErrorHandler(); }
    };
}
```

- A serializer bound to a concrete type avoids "default typing" (class names written into the JSON), which has a history of deserialization vulnerabilities when someone else can write to Redis. The old `RedisSerializer.json()` is deprecated in Spring Data Redis 4.
- Per-entry TTL: `RedisCacheWriter.TtlFunction` (Spring Data Redis 3.2+), useful for adding jitter against mass expiry.
- Evict after commit: publish an event inside the transaction, handle it with `@TransactionalEventListener(phase = AFTER_COMMIT)` and call `cache.evict(id)`.
::::
