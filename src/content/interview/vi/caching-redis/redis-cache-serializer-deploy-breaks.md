---
title: "Deploy bản mới xong, API đọc cache `@Cacheable` từ Redis báo `SerializationException`. Vì sao, và cấu hình thế nào cho an toàn?"
level: mid
access: pro
order: 150
subtopic: cache-basics
tier: extended
tags: [spring-cache, redis, serialization, deployment]
posts: [cache-aside-va-invalidation, redis-cau-truc-du-lieu-thuc-te]
related: [spring-cache-cacheable-redis, cache-avalanche-breakdown, cache-ttl-too-short-too-long, jpa-entity-vs-dto-api-response]
quiz:
  question: "Cache Redis dùng serializer JDK mặc định. Bản mới chuyển `ProductDto` sang package khác, deploy xong mọi lần đọc cache đều lỗi. Cách sửa bền nhất?"
  options:
    - "Tăng TTL để các key cũ sống lâu hơn trong lúc deploy"
    - "Bắt exception ở controller và trả về lỗi 500 dễ đọc hơn"
    - "Chạy `FLUSHALL` trên Redis sau mỗi lần deploy bản mới"
    - "JSON theo kiểu cố định, prefix key có phiên bản, lỗi đọc coi là miss"
  answer: 3
  why: "Serializer JDK ghi cả tên class và cấu trúc, đổi class là bản mới không đọc được dữ liệu cũ. JSON theo kiểu cố định bớt phụ thuộc tên class, prefix phiên bản tách dữ liệu cũ, error handler giữ API sống."
  wrong:
    - "Key cũ sống lâu hơn thì bản mới càng gặp dữ liệu không đọc được lâu hơn."
    - "Người dùng vẫn nhận lỗi 500, và cache vẫn hỏng cho tới khi các key cũ hết hạn."
    - "`FLUSHALL` xoá mọi dữ liệu trong Redis, kể cả của tính năng khác, và pod cũ còn chạy lại ghi tiếp định dạng cũ."
---

## Trả lời ngắn

Serializer **JDK mặc định** gắn dữ liệu với **tên và cấu trúc class**. Bản mới đổi DTO thì **không đọc được giá trị cũ**.

| Serializer | Đổi DTO thì sao |
|---|---|
| JDK (mặc định) | đổi field, `serialVersionUID`, package: lỗi đọc |
| JSON kèm tên class | đổi tên hay package class: lỗi đọc |
| JSON theo kiểu + prefix `v2:` | đổi lớn thì lên `v3:`, key cũ tự hết hạn |

**3 ý phải nói:**

1. Dùng JSON theo kiểu cố định, prefix key có phiên bản.
2. Rolling deploy: bản cũ và mới đọc chung key.
3. Lỗi đọc cache coi như miss, không trả 500.

## 1. Vì sao deploy làm hỏng cache?

Giống hộp đồ đông lạnh dán nhãn bằng mã của tủ cũ: đổi tủ mới, mã không khớp, không lấy ra được.

- Thêm, bớt field khi không cố định `serialVersionUID`: `InvalidClassException`.
- Đổi tên, đổi package class: `ClassNotFoundException`.
- Cache entity JPA: dính proxy lazy, vòng lặp quan hệ; nên cache DTO.

## 2. Cấu hình thế nào?

```java
RedisCacheConfiguration.defaultCacheConfig()
    .entryTtl(Duration.ofMinutes(10))
    .computePrefixWith(name -> "v2:" + name + "::")          // đổi DTO lớn thì lên v3
    .serializeValuesWith(SerializationPair.fromSerializer(
        new JacksonJsonRedisSerializer<>(mapper, ProductDto.class)));  // không lưu tên class
```

Đây là class của Boot 4 (Jackson 3). Boot 3 dùng `Jackson2JsonRedisSerializer`, nay đã deprecated.

Mỗi cache một cấu hình riêng qua `RedisCacheManagerBuilderCustomizer`.

## 3. Lỗi đọc cache thì sao?

Mặc định `SimpleCacheErrorHandler` ném lỗi ra, API trả 500. Viết `CacheErrorHandler` riêng: `handleCacheGetError` chỉ log, Spring coi như miss rồi gọi method thật.

## Câu hỏi nối tiếp

- **Rolling deploy, hai bản chạy cùng lúc?** Prefix phiên bản cho mỗi bản đọc key của riêng nó, không ghi đè nhau.
- **Cache entity JPA được không?** Không nên; cache DTO nhỏ, ổn định.
- **Bẫy:** "Cứ `FLUSHALL` sau mỗi deploy." Cache rỗng cùng lúc dồn tải vào DB; xem [cache avalanche](https://steelreed.com/interview/caching-redis/cache-avalanche-breakdown/).
