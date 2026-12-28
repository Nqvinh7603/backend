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

`Cache-Control` cho trình duyệt và CDN biết được lưu response ở đâu, dùng trong bao lâu. Hết hạn thì client gửi lại ETag, dữ liệu chưa đổi thì server trả `304` không kèm body.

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
2. `no-cache` cho lưu nhưng phải hỏi lại.
3. Dữ liệu cá nhân dùng `private`.

## 1. Response `304` không có body

Mở tab Network rồi tải lại `/products/42` sau hơn một phút, bạn sẽ thấy status `304`. Bản lưu đã quá 60 giây nên trình duyệt hỏi lại server, kèm ETag cũ trong header `If-None-Match`. ETag vẫn khớp, vậy là trình duyệt dùng tiếp bản đang có.

```java
return ResponseEntity.ok()
    .eTag("\"" + p.version() + "\"")      // khớp If-None-Match → 304
    .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
    .body(p);
```

ETag ở đây lấy từ cột `version`. Code này vẫn đọc `p` từ DB, chỉ bớt được phần ghi JSON và gửi body. Muốn bớt cả query nặng thì đọc riêng `version` trước rồi gọi `request.checkNotModified(etag)`.

## 2. Các directive của `Cache-Control`

| Directive | Ý nghĩa |
|---|---|
| `max-age=60` | Dùng thẳng trong 60 giây, không hỏi server |
| `public` | CDN và trình duyệt đều được lưu |
| `private` | Chỉ trình duyệt được lưu |
| `no-cache` | Được lưu, nhưng phải hỏi lại trước mỗi lần dùng |
| `no-store` | Không lưu ở đâu cả |

## 3. Hồ sơ người dùng phải để `private`

`GET /me` trả dữ liệu khác nhau cho từng người trên cùng một URL. Nếu response mang `public`, CDN có thể giữ hồ sơ của người A rồi trả cho người B. Đặt `private` thì chỉ trình duyệt của A giữ bản đó. Trang có số dư hay giấy tờ thì nên dùng hẳn `no-store`.

## Câu hỏi nối tiếp

- **Xoá cache CDN thế nào?** Đặt TTL ngắn và gọi purge khi dữ liệu đổi. File tĩnh thì đổi tên theo nội dung, như `app.3f2a.js`.
- **`Last-Modified` khác gì ETag?** Nó so theo thời gian, chỉ chính xác tới giây. Hai lần sửa trong cùng một giây thì chỉ ETag phân biệt được.
- **Bẫy:** Dùng `no-cache` để cấm lưu dữ liệu nhạy cảm thì bản sao vẫn nằm trên máy người dùng. Cấm lưu phải là `no-store`.
