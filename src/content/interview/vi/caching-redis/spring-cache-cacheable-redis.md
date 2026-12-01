---
title: "Caching trong Spring Boot với Redis: @Cacheable hoạt động thế nào, và cache-aside nằm ở đâu?"
level: mid
access: pro
order: 140
subtopic: cache-basics
tags: [spring-cache, redis, cacheable, cache-aside]
posts: [cache-aside-va-invalidation, redis-cau-truc-du-lieu-thuc-te]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, spring-jdk-dynamic-proxy-vs-cglib, cache-avalanche-breakdown]
quiz:
  question: "Trong `ProductService`, method `list()` gọi `this.find(id)`, và `find` có `@Cacheable`. Lời gọi này có dùng cache không?"
  options:
    - "Có, vì `@Cacheable` gắn trên chính method được gọi"
    - "Có, miễn là ứng dụng đã bật `@EnableCaching`"
    - "Có, nhưng chỉ khi `find` được khai báo `final`"
    - "Không, vì self-invocation không đi qua proxy"
  answer: 3
  why: "`@Cacheable` chạy nhờ proxy AOP bọc bean; `this.find` gọi thẳng object thật nên bỏ qua proxy. `@EnableCaching` là cần nhưng không đủ: phải gọi qua bean khác."
---

## Trả lời ngắn

`@Cacheable` là **cache-aside do framework làm hộ**: **proxy AOP** tính key từ tham số, **hit** thì trả luôn và **không chạy method**, **miss** thì chạy method rồi ghi vào cache. Có `spring-boot-starter-data-redis` thì Boot tự tạo **`RedisCacheManager`**.

```mermaid
flowchart TD
  C["Gọi find với id 1"] --> P["Proxy tính key"]
  P --> R{"Có trong Redis?"}
  R -->|"hit"| H["Trả luôn, method không chạy"]
  R -->|"miss"| M["Chạy method, query DB"]
  M --> S["Ghi key products::1"]
```

**3 ý phải nói:**

1. **`@CacheEvict`** xoá key khi ghi, **`@CachePut`** luôn chạy method và ghi đè; cần `@EnableCaching`.
2. Cache "không ăn" khi **self-invocation** (`this.find`) hoặc method **không public**: lời gọi không đi qua proxy.
3. Luôn **đặt TTL** (mặc định không hết hạn), **cache DTO** thay entity JPA, serializer JSON, **evict sau commit**.

## 1. Code tối thiểu?

```java
@Service
class ProductService {
    @Cacheable(cacheNames = "products", key = "#id")
    public ProductDto find(long id) { return repo.findById(id).map(ProductDto::from).orElseThrow(); }

    @CacheEvict(cacheNames = "products", key = "#cmd.id")
    @Transactional
    public void update(UpdateProduct cmd) { /* ghi DB */ }
}
// find(1) lần 1: query DB, ghi Redis key "products::1"
// find(1) lần 2: lấy từ Redis, method không chạy
```

```yaml
spring.cache.redis.time-to-live: 10m      # mặc định không hết hạn
spring.cache.redis.cache-null-values: false
```

## 2. Vì sao `@Cacheable` "không ăn"?

- **Self-invocation**: gọi `this.find(id)` trong cùng class đi thẳng vào object, **không qua proxy**.
- Method **không public**, hoặc bean không do Spring tạo (`new ProductService()`).
- **Key khác nhau** mỗi lần: tham số là object không có `equals`/`hashCode`, hoặc không chỉ định `key` khi method nhiều tham số.
- Thiếu `@EnableCaching`.

## 3. Những bẫy khi dùng với Redis?

| Bẫy | Hậu quả | Cách xử lý |
|---|---|---|
| Không đặt TTL | Dữ liệu cũ sống mãi nếu lỡ không evict | `time-to-live`, hoặc TTL riêng từng cache |
| Serializer mặc định là JDK | Đổi class là đọc lỗi, khó xem bằng `redis-cli` | Serializer JSON có kiểu rõ ràng |
| Cache **entity JPA** | Lazy proxy, dính session | Cache DTO |
| `@CacheEvict` trên method `@Transactional` | Tuỳ thứ tự proxy, có thể xoá **trước commit**: reader kịp nạp lại bản cũ | `transactionAware()` trên `RedisCacheManager`, hoặc xoá sau commit |
| `sync = true` | Chỉ khoá **trong một JVM** | Nhiều pod vẫn cùng nạp; cần lock phân tán nếu nạp rất đắt |

## Câu hỏi nối tiếp

- **Cache hai tầng Caffeine + Redis?** Không có sẵn; tự viết `CacheManager` tổ hợp hoặc dùng thư viện, nhớ invalidate local cache qua pub/sub.
- **Redis sập thì `@Cacheable` ném lỗi?** Có, mặc định lỗi cache làm hỏng request; cấu hình `CacheErrorHandler` để log rồi đọc DB.
- **Bẫy:** "`@Cacheable` lo luôn invalidation." Nó chỉ đọc và ghi; xoá khi dữ liệu đổi là việc của bạn.

::::deep[TTL và serializer riêng cho từng cache (Spring Boot 4, Jackson 3)]
```java
@Bean
RedisCacheManagerBuilderCustomizer productCache() {
    var cfg = RedisCacheConfiguration.defaultCacheConfig()
        .entryTtl(Duration.ofMinutes(10))
        .disableCachingNullValues()
        .serializeValuesWith(SerializationPair.fromSerializer(
            new JacksonJsonRedisSerializer<>(ProductDto.class)));   // JSON, biết kiểu
    return builder -> builder.withCacheConfiguration("products", cfg);
}

@Bean
CachingConfigurer cacheErrors() {
    return new CachingConfigurer() {
        @Override public CacheErrorHandler errorHandler() { return new LoggingCacheErrorHandler(); }
    };
}
```

- Serializer theo kiểu cụ thể tránh "default typing" (ghi tên class vào JSON), vốn có lịch sử lỗ hổng deserialize khi dữ liệu Redis bị ghi bởi bên khác. `RedisSerializer.json()` cũ đã deprecate trong Spring Data Redis 4.
- TTL theo từng entry: `RedisCacheWriter.TtlFunction` (Spring Data Redis 3.2+), dùng để thêm jitter chống hết hạn đồng loạt.
- Xoá sau commit: phát event trong transaction, nghe bằng `@TransactionalEventListener(phase = AFTER_COMMIT)` rồi `cache.evict(id)`.
::::
