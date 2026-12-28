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
  wrong:
    - "The annotation does nothing by itself. A proxy must intercept the call, and `this.find` does not pass through it."
    - "`@EnableCaching` only creates the proxy around the bean. A call through `this` stays inside the object, where the proxy cannot see it."
    - "`final` does not help and makes it worse: a CGLIB proxy cannot override a `final` method, so caching never applies."
---

## Short answer

`@Cacheable` is cache-aside done for you by Spring. A proxy wraps the bean: on a hit it returns at once and the method never runs; on a miss it runs the method and writes Redis. Calling `this.method()` inside the class skips the proxy.

```mermaid
flowchart TD
  C["Call find with id 1"] --> P["Proxy builds the key"]
  P --> R{"In Redis?"}
  R -->|"hit"| H["Return, method not run"]
  R -->|"miss"| M["Run method, query DB"]
  M --> S["Write key products::1"]
```

**3 points to say:**

1. Self-invocation does not go through the proxy.
2. `@CacheEvict` on writes, ideally after commit.
3. Always set a TTL; cache DTOs.

## 1. How `@Cacheable` handles a hit and a miss

Call `find(1)` twice. The first time, Redis has no `products::1`, so the proxy lets the method run, the `select` shows up in the log and the result is written to Redis. The second time the proxy takes it straight from Redis and not a line of the method body runs.

```java
@Cacheable(cacheNames = "products", key = "#id")
public ProductDto find(long id) { return repo.findById(id).map(ProductDto::from).orElseThrow(); }

@CacheEvict(cacheNames = "products", key = "#cmd.id")
@Transactional
public void update(UpdateProduct cmd) { /* write DB */ }
```

```yaml
spring.cache.redis.time-to-live: 10m   # default: never expires
```

## 2. `@Cacheable` is skipped when called through `this`

If the annotation is there and the SQL still runs every time, usually another method in `ProductService` is calling `this.find(id)`. That call goes straight to the real object, and the proxy outside never sees it. `@EnableCaching` doesn't help here; move `find` to another bean and call it through that bean.

Two more places to look: a method that isn't public, and a bean you created with `new` instead of getting it from Spring.

## 3. Settings to change when the cache is Redis

- Set `time-to-live`, globally or per cache.
- Replace the default JDK serializer with a JSON serializer for a concrete type.
- Cache DTOs, not JPA entities.
- Turn on `transactionAware()` so keys are deleted after commit. Delete before commit and another request can read the old row from the DB and put it back in Redis.

With `sync = true`, when many threads miss together only one loads the value, but by default the lock covers a single JVM.

## Follow-up questions

- **What if Redis is down?** By default a cache error fails the request; configure a `CacheErrorHandler` to log and read the DB.
- **Two-level Caffeine + Redis?** Not built in; compose a `CacheManager` and clear local caches via pub/sub.
- **Trap:** Adding `@Cacheable` and forgetting the write path. Spring can't know the row changed, so without `@CacheEvict` customers see the old value until the TTL ends.
