---
title: "HTTP caching hoạt động thế nào: Cache-Control, no-cache, no-store và ETag?"
level: mid
access: pro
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
  wrong:
    - "Cấm lưu hoàn toàn là `no-store`. `no-cache` vẫn cho lưu, chỉ bắt hỏi lại server trước khi dùng."
    - "Chỉ browser được lưu là ý nghĩa của `private`. `no-cache` áp dụng cho cả cache dùng chung như CDN."
    - "Dùng lại không cần hỏi là hành vi của riêng `max-age`. `no-cache` bắt revalidate mỗi lần, dù bản lưu còn mới."
---

## Trả lời ngắn

**`Cache-Control`** báo trình duyệt, CDN được lưu response **bao lâu, ở đâu**. **ETag** là số phiên bản: chưa đổi thì server trả **`304`** không body.

```mermaid
flowchart TD
  R["client cần response"] --> F{"còn trong max-age?"}
  F -->|"còn tươi"| U["dùng bản đã lưu"]
  F -->|"hết hạn hoặc no-cache"| Q["gửi If-None-Match"]
  Q -->|"ETag khớp"| N["304, không body"]
  Q -->|"đã đổi"| O["200 + ETag mới"]
```




**3 ý phải nói:**

1. `no-store` cấm lưu.
2. `no-cache` lưu nhưng phải hỏi lại.
3. Dữ liệu cá nhân dùng `private`.

## 1. Các directive chính?

Giống hạn dùng trên hộp sữa: còn hạn thì uống luôn, hết hạn thì hỏi cửa hàng xem còn dùng được không.

| Directive | Ý nghĩa |
|---|---|
| `max-age=60` | Dùng thẳng trong 60 giây |
| `public` / `private` | CDN được lưu / chỉ trình duyệt |
| `no-cache` | Lưu được, nhưng phải hỏi lại mỗi lần |
| `no-store` | Không lưu ở đâu cả |

## 2. Dùng ETag trong Spring thế nào?

```java
return ResponseEntity.ok()
    .eTag("\"" + p.version() + "\"")      // khớp If-None-Match → 304
    .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
    .body(p);
```

Lấy ETag từ cột `version` thì server không phải dựng lại response.

## 3. Cache response của user đã đăng nhập được không?

Được, nhưng dùng **`private`**. Đặt `public` cho dữ liệu cá nhân là lỗi rò rỉ kinh điển: **CDN trả hồ sơ người A cho người B**.

## Câu hỏi nối tiếp

- **Xoá cache CDN thế nào?** TTL ngắn kèm purge, hoặc tên file có version (`app.3f2a.js`).
- **`Last-Modified` khác ETag?** Theo thời gian, chính xác tới giây; ETag chính xác hơn.
- **Bẫy:** "`no-cache` nghĩa là không cache." Đó là `no-store`; `no-cache` vẫn lưu và hỏi lại.
