---
title: "Caching in Spring Boot with Redis: how does @Cacheable work, and where is cache-aside in it?"
level: mid
access: pro
order: 140
subtopic: cache-basics
tags: [spring-cache, redis, cacheable, cache-aside]
posts: [cache-aside-va-invalidation, redis-cau-truc-du-lieu-thuc-te]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, spring-jdk-dynamic-proxy-vs-cglib, cache-avalanche-breakdown]
quiz:
  question: "In `ProductService`, method `list()` calls `this.find(id)`, and `find` has `@Cacheable`. Does this call use the cache?"
  options:
    - "Yes, because `@Cacheable` sits on the method being called"
    - "Yes, as long as the app has `@EnableCaching`"
    - "Yes, but only if `find` is declared `final`"
    - "No, because self-invocation does not go through the proxy"
  answer: 3
  why: "`@Cacheable` works through an AOP proxy around the bean; `this.find` calls the real object and skips the proxy. `@EnableCaching` is needed but not enough: the call must come through another bean."
---

## Short answer

`@Cacheable` is **cache-aside done by the framework**: an **AOP proxy** builds the key from the arguments; on a **hit** it returns right away and **doesn't run the method**, on a **miss** it runs the method and writes the result to the cache. With `spring-boot-starter-data-redis`, Boot creates a **`RedisCacheManager`** for you.

```mermaid
flowchart TD
  C["Call find with id 1"] --> P["Proxy builds the key"]
  P --> R{"In Redis?"}
  R -->|"hit"| H["Return, method not run"]
  R -->|"miss"| M["Run method, query DB"]
  M --> S["Write key products::1"]
```

**3 points to say:**

1. **`@CacheEvict`** deletes the key on write, **`@CachePut`** always runs the method and overwrites; you need `@EnableCaching`.
2. Caching "does nothing" on **self-invocation** (`this.find`) or a **non-public** method: the call doesn't go through the proxy.
3. Always **set a TTL** (the default never expires), **cache DTOs** not JPA entities, use a JSON serializer, **evict after commit**.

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
