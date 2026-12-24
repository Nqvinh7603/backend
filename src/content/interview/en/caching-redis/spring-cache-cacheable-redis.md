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

`@Cacheable` is **cache-aside done by Spring**: a **proxy** wraps the bean; on a **hit** it returns at once and **the method never runs**, on a **miss** it runs the method and writes Redis. Calling `this.method()` inside the class **skips the proxy**.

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

## 1. Minimal code?

Like a secretary outside the director's office: known questions get answered on the spot. But when the director asks themselves (`this.find`), the secretary never hears it.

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

## 2. Why does the cache "not work"?

- **Self-invocation**: `this.find(id)` calls the object directly, not the proxy. `@EnableCaching` is needed but not enough.
- The method is not public, or the bean was created with `new`.
- A parameter object lacks `equals`/`hashCode`, so the key differs every time.

## 3. Traps with Redis?

| Trap | Fix |
|---|---|
| No TTL | `time-to-live`, or a TTL per cache |
| Default JDK serializer | a JSON serializer for a concrete type |
| Caching JPA entities | cache DTOs |
| Evicting before commit | `transactionAware()`, or evict after commit |
| `sync = true` | only locks within one JVM |

## Follow-up questions

- **What if Redis is down?** By default a cache error fails the request; configure a `CacheErrorHandler` to log and read the DB.
- **Two-level Caffeine + Redis?** Not built in; compose a `CacheManager` and clear local caches via pub/sub.
- **Trap:** "`@Cacheable` handles invalidation too." It only reads and writes; evicting on change is your job.
