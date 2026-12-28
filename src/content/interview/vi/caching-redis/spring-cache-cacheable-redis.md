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

`@Cacheable` là cache-aside do Spring làm hộ. Một proxy bọc bean: hit thì trả luôn, không chạy method; miss thì chạy method rồi ghi Redis. Gọi `this.method()` trong cùng class thì bỏ qua proxy.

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

## 1. `@Cacheable` xử lý hit và miss như thế nào

Thử gọi `find(1)` hai lần. Lần đầu Redis chưa có `products::1`, proxy cho method chạy, câu `select` hiện trong log và kết quả được ghi vào Redis. Lần sau proxy lấy thẳng từ Redis, thân method không chạy dòng nào.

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

## 2. `@Cacheable` không chạy khi gọi qua `this`

Có annotation mà SQL vẫn chạy mỗi lần thì thường là do một method khác trong `ProductService` gọi `this.find(id)`. Lời gọi đó đi thẳng vào object thật, proxy đứng ngoài không biết. Bật `@EnableCaching` cũng không cứu được; chuyển `find` sang bean khác rồi gọi qua bean đó.

Còn hai chỗ nữa nên xem: method không public, và bean tự `new` chứ không lấy từ Spring.

## 3. Cấu hình cần chỉnh khi cache bằng Redis

- Đặt `time-to-live`, chung hoặc riêng cho từng cache.
- Thay serializer JDK mặc định bằng serializer JSON cho kiểu cụ thể.
- Cache DTO, đừng cache entity JPA.
- Bật `transactionAware()` để xoá key sau commit. Xoá trước commit thì request khác kịp đọc bản cũ từ DB và cất lại vào Redis.

Thêm `sync = true` thì nhiều thread cùng miss chỉ một thread nạp, nhưng mặc định chỉ khoá trong một JVM.

## Câu hỏi nối tiếp

- **Redis sập thì sao?** Mặc định lỗi cache làm hỏng request; cấu hình `CacheErrorHandler` để log rồi đọc DB.
- **Cache hai tầng Caffeine + Redis?** Không có sẵn; tự ghép `CacheManager`, xoá local cache qua pub/sub.
- **Bẫy:** Gắn `@Cacheable` rồi quên đường ghi. Spring không biết dữ liệu trong DB đã đổi, nên thiếu `@CacheEvict` là khách thấy bản cũ tới hết TTL.
