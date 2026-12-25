---
title: "Right after a deploy, reading `@Cacheable` entries from Redis throws `SerializationException`. Why, and how do you configure it safely?"
level: mid
access: pro
order: 150
subtopic: cache-basics
tier: extended
tags: [spring-cache, redis, serialization, deployment]
posts: [cache-aside-va-invalidation, redis-cau-truc-du-lieu-thuc-te]
related: [spring-cache-cacheable-redis, cache-avalanche-breakdown, cache-ttl-too-short-too-long, jpa-entity-vs-dto-api-response]
quiz:
  question: "A Redis cache uses the default JDK serializer. The new release moves `ProductDto` to another package, and after the deploy every cache read fails. The most durable fix?"
  options:
    - "Raise the TTL so the old keys live longer during the deploy"
    - "Catch the exception in the controller and return a cleaner 500"
    - "Run `FLUSHALL` on Redis after every new release goes out"
    - "Typed JSON, a versioned key prefix, and cache read errors as misses"
  answer: 3
  why: "The JDK serializer stores the class name and layout, so changing the class means new code can't read old data. Typed JSON drops the class-name dependency, a versioned prefix separates old data, and an error handler keeps the API up."
  wrong:
    - "Longer-lived old keys only mean the new release keeps hitting unreadable data for longer."
    - "Users still get a 500, and the cache stays broken until the old keys expire."
    - "`FLUSHALL` wipes everything in Redis, other features' data included, and old pods still running write the old format back."
---

## Short answer

The **default JDK serializer** ties stored values to the **class name and layout**. When a release changes the DTO, it **can't read the old values**.

| Serializer | When the DTO changes |
|---|---|
| JDK (default) | field, `serialVersionUID` or package change: read fails |
| JSON with class name | class rename or package move: read fails |
| Typed JSON + `v2:` prefix | big change goes to `v3:`, old keys expire |

**3 points to say:**

1. Use typed JSON and a versioned key prefix.
2. Rolling deploy: old and new versions read the same keys.
3. Treat cache read errors as misses, not 500s.

## 1. Why does a deploy break the cache?

Like frozen food boxes labelled with the old freezer's codes: get a new freezer and the codes don't match, so you can't find anything.

- Adding or removing fields without a fixed `serialVersionUID`: `InvalidClassException`.
- Renaming the class or moving its package: `ClassNotFoundException`.
- Caching JPA entities: lazy proxies and relationship cycles; cache DTOs instead.

## 2. How to configure it

```java
RedisCacheConfiguration.defaultCacheConfig()
    .entryTtl(Duration.ofMinutes(10))
    .computePrefixWith(name -> "v2:" + name + "::")          // big DTO change: go to v3
    .serializeValuesWith(SerializationPair.fromSerializer(
        new JacksonJsonRedisSerializer<>(mapper, ProductDto.class)));  // no class name stored
```

That is the Boot 4 class (Jackson 3). Boot 3 uses `Jackson2JsonRedisSerializer`, now deprecated.

Give each cache its own configuration through a `RedisCacheManagerBuilderCustomizer`.

## 3. What about cache read errors?

By default `SimpleCacheErrorHandler` rethrows and the API returns 500. Write your own `CacheErrorHandler`: `handleCacheGetError` only logs, and Spring treats it as a miss and calls the real method.

## Follow-up questions

- **Rolling deploy with two versions live?** The versioned prefix gives each version its own keys, so they don't overwrite each other.
- **Cache JPA entities?** Better not; cache small, stable DTOs.
- **Trap:** "Just `FLUSHALL` after every deploy." An empty cache everywhere at once floods the DB; see [cache avalanche](https://steelreed.com/en/interview/caching-redis/cache-avalanche-breakdown/).
