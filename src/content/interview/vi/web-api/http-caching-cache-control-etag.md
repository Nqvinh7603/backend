---
title: "HTTP caching hoạt động thế nào: Cache-Control, no-cache, no-store và ETag?"
level: mid
access: free
order: 110
tags: [http, caching, performance]
posts: [thiet-ke-rest-api-spring-boot]
related: [rest-api-pagination-offset-vs-cursor, http-methods-get-post-put-delete]
---

## Trả lời ngắn

`Cache-Control` cho browser, CDN, proxy biết được lưu response bao lâu và ở đâu. `no-store` cấm lưu hoàn toàn; `no-cache` cho lưu nhưng bắt hỏi lại server trước mỗi lần dùng. ETag là "phiên bản" của response: client gửi `If-None-Match`, nếu không đổi server trả `304 Not Modified` không body, tiết kiệm băng thông. HTTP caching khác cache trong ứng dụng (Redis, Caffeine) ở chỗ nó nằm ngoài server và giảm cả số request tới server.

## Giải thích sâu

### Các directive chính
| Directive | Ý nghĩa |
|---|---|
| `max-age=60` | Tươi trong 60s, dùng không cần hỏi server |
| `s-maxage=300` | TTL riêng cho shared cache (CDN) |
| `public` / `private` | CDN được lưu / chỉ browser của người dùng được lưu |
| `no-cache` | Lưu được, phải revalidate mỗi lần |
| `no-store` | Không lưu ở đâu cả (dữ liệu nhạy cảm) |
| `stale-while-revalidate=30` | Trả bản cũ trong lúc làm mới ngầm |

### ETag và conditional request
```java
@GetMapping("/products/{id}")
ResponseEntity<ProductDto> get(@PathVariable long id) {
    ProductDto p = service.get(id);
    return ResponseEntity.ok()
        .eTag("\"" + p.version() + "\"")
        .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
        .body(p);
}
```
`ShallowEtagHeaderFilter` tự tính ETag từ hash body — tiết kiệm băng thông nhưng server vẫn tốn CPU sinh response. ETag từ `version` tiết kiệm cả hai. ETag còn dùng với `If-Match` cho optimistic locking khi PUT.

### Response của user đã đăng nhập
Được, nhưng dùng `private` (chỉ browser) hoặc `Vary: Authorization`. Đặt `public` cho dữ liệu cá nhân là lỗi rò rỉ dữ liệu kinh điển: CDN trả profile người A cho người B.

### API GET nóng và chậm: thứ tự tối ưu
1. Sửa gốc: query, index, N+1, payload quá lớn (projection, phân trang, nén gzip/br).
2. HTTP cache/CDN cho dữ liệu công khai.
3. Cache ứng dụng (Caffeine local + Redis) kèm chiến lược invalidation, chống stampede.
4. Read replica, precompute/denormalize.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: invalidation trên CDN thế nào? TTL ngắn + purge API, hoặc URL có version cho tài nguyên tĩnh (`app.3f2a.js` với `max-age` 1 năm, `immutable`).
- Senior: đo cache hit ratio; cache chỉ có giá trị khi tỷ lệ đọc/ghi cao và dữ liệu chịu được độ cũ.
- **Hiểu lầm thường gặp:** `no-cache` nghĩa là không cache. Đó là `no-store`; `no-cache` vẫn lưu và revalidate.
