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
  wrong:
    - "Annotation tự nó không làm gì. Phải có proxy chặn lời gọi, mà `this.find` thì không đi qua proxy."
    - "`@EnableCaching` chỉ tạo proxy quanh bean. Lời gọi qua `this` nằm bên trong object nên proxy không thấy."
    - "`final` không giúp gì, còn hại thêm: proxy CGLIB không override được method `final` nên cache không chạy."
---

## Trả lời ngắn

`@Cacheable` là **cache-aside do Spring làm hộ**: một **proxy** bọc bean, **hit** thì trả luôn và **không chạy method**, **miss** thì chạy method rồi ghi Redis. Gọi `this.method()` trong cùng class thì **bỏ qua proxy**.

```mermaid
flowchart TD
  C["Gọi find với id 1"] --> P["Proxy tính key"]
  P --> R{"Có trong Redis?"}
  R -->|"hit"| H["Trả luôn, method không chạy"]
  R -->|"miss"| M["Chạy method, query DB"]
  M --> S["Ghi key products::1"]
```

**3 ý phải nói:**

1. Self-invocation không đi qua proxy.
2. `@CacheEvict` khi ghi, nên xoá sau commit.
3. Luôn đặt TTL, cache DTO.

## 1. Code tối thiểu?

Giống thư ký đứng trước phòng giám đốc: câu hỏi cũ thì thư ký trả lời luôn. Nhưng giám đốc tự hỏi chính mình (`this.find`) thì thư ký không biết.

```java
@Cacheable(cacheNames = "products", key = "#id")
public ProductDto find(long id) { return repo.findById(id).map(ProductDto::from).orElseThrow(); }

@CacheEvict(cacheNames = "products", key = "#cmd.id")
@Transactional
public void update(UpdateProduct cmd) { /* ghi DB */ }
```

```yaml
spring.cache.redis.time-to-live: 10m   # mặc định không hết hạn
```

## 2. Vì sao cache "không ăn"?

- **Self-invocation**: `this.find(id)` gọi thẳng object, không qua proxy. `@EnableCaching` cần nhưng không đủ.
- Method không public, hoặc bean tự `new`.
- Tham số là object thiếu `equals`/`hashCode`, nên key mỗi lần một khác.

## 3. Bẫy khi dùng với Redis?

| Bẫy | Cách xử lý |
|---|---|
| Không đặt TTL | `time-to-live`, hoặc TTL riêng từng cache |
| Serializer JDK mặc định | serializer JSON theo kiểu cụ thể |
| Cache entity JPA | cache DTO |
| Evict trước commit | `transactionAware()`, hoặc xoá sau commit |
| `sync = true` | chỉ khoá trong một JVM |

## Câu hỏi nối tiếp

- **Redis sập thì sao?** Mặc định lỗi cache làm hỏng request; cấu hình `CacheErrorHandler` để log rồi đọc DB.
- **Cache hai tầng Caffeine + Redis?** Không có sẵn; tự ghép `CacheManager`, xoá local cache qua pub/sub.
- **Bẫy:** "`@Cacheable` lo luôn invalidation." Nó chỉ đọc và ghi; xoá khi dữ liệu đổi là việc của bạn.
