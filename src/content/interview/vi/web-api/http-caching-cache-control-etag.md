---
title: "HTTP caching hoạt động thế nào: Cache-Control, no-cache, no-store và ETag?"
level: mid
access: free
order: 130
subtopic: http-network
tags: [http, caching, performance]
posts: [thiet-ke-rest-api-spring-boot]
related: [offset-vs-keyset-pagination, http-methods-get-post-put-delete]
quiz:
  question: "Response có header `Cache-Control: no-cache`. Browser được làm gì với nó?"
  options:
    - "Không được lưu ở bất kỳ đâu"
    - "Được lưu, nhưng phải revalidate với server trước mỗi lần dùng"
    - "Chỉ browser được lưu, CDN thì không"
    - "Được lưu và dùng lại tự do tới khi hết `max-age`"
  answer: 1
  why: "`no-cache` vẫn cho lưu nhưng bắt hỏi lại server (ví dụ bằng ETag, được `304` nếu chưa đổi). Cấm lưu hoàn toàn là `no-store`; chỉ browser được lưu là `private`."
---

## Trả lời ngắn

**`Cache-Control`** báo browser, CDN, proxy được lưu response **bao lâu và ở đâu**. **ETag** là phiên bản của response: client gửi `If-None-Match`, chưa đổi thì server trả **`304 Not Modified`** không body.

```mermaid
flowchart TD
  R["client cần response"] --> F{"còn trong max-age?"}
  F -->|"còn tươi"| U["dùng bản đã lưu"]
  F -->|"hết hạn hoặc no-cache"| Q["gửi If-None-Match"]
  Q -->|"ETag khớp"| N["304, không body"]
  Q -->|"đã đổi"| O["200 + ETag mới"]
```

**3 ý phải nói:**

1. **`no-store`** cấm lưu hoàn toàn; **`no-cache`** vẫn lưu nhưng phải **revalidate** trước mỗi lần dùng.
2. **ETag + `If-None-Match`** → **`304`** không body khi response chưa đổi.
3. HTTP cache nằm **ngoài server** (browser, CDN), khác Redis/Caffeine; dữ liệu cá nhân chỉ **`private`**, không bao giờ `public`.

## 1. Các directive chính?

| Directive | Ý nghĩa |
|---|---|
| `max-age=60` | Tươi trong 60s, dùng không cần hỏi server |
| `s-maxage=300` | TTL riêng cho shared cache (CDN) |
| `public` / `private` | CDN được lưu / chỉ browser của người dùng |
| `no-cache` | Lưu được, phải revalidate mỗi lần |
| `no-store` | Không lưu ở đâu cả (dữ liệu nhạy cảm) |
| `stale-while-revalidate=30` | Trả bản cũ trong lúc làm mới ngầm |

## 2. ETag dùng trong Spring thế nào?

```java
@GetMapping("/products/{id}")
ResponseEntity<ProductDto> get(@PathVariable long id) {
    ProductDto p = service.get(id);
    return ResponseEntity.ok()
        .eTag("\"" + p.version() + "\"")            // khớp If-None-Match → 304
        .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
        .body(p);
}
```

- **`ShallowEtagHeaderFilter`**: tự tính ETag từ hash body; tiết kiệm băng thông nhưng server vẫn tốn CPU sinh response.
- **ETag từ `version`**: tiết kiệm cả hai. Còn dùng với **`If-Match`** cho optimistic locking khi PUT.

## 3. Cache response của user đã đăng nhập được không?

Được, nhưng dùng **`private`** (chỉ browser) hoặc `Vary: Authorization`. Đặt `public` cho dữ liệu cá nhân là lỗi rò rỉ kinh điển: **CDN trả profile người A cho người B**.

## 4. API GET nóng và chậm: tối ưu theo thứ tự nào?

1. **Sửa gốc**: query, index, N+1, payload lớn (projection, phân trang, nén gzip/br).
2. **HTTP cache/CDN** cho dữ liệu công khai.
3. **Cache ứng dụng** (Caffeine local + Redis), có chiến lược invalidation, chống stampede.
4. **Read replica**, precompute/denormalize.

## Câu hỏi nối tiếp

- **Invalidate CDN thế nào?** TTL ngắn + purge API, hoặc URL có version cho tài nguyên tĩnh (`app.3f2a.js` với `max-age` 1 năm, `immutable`).
- **Khi nào cache đáng giá?** Tỉ lệ đọc/ghi cao và dữ liệu chịu được độ cũ; đo cache hit ratio.
- **`Last-Modified` khác ETag?** Theo thời gian, độ phân giải 1 giây; ETag chính xác hơn.
- **Bẫy:** "`no-cache` nghĩa là không cache." Đó là `no-store`; `no-cache` vẫn lưu và revalidate.
