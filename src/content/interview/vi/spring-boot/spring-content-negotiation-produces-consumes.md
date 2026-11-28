---
title: "Content negotiation là gì? produces, consumes và lỗi 406, 415 liên quan thế nào?"
level: mid
access: free
order: 360
tags: [spring-mvc, content-negotiation, http]
posts: [web-va-rest-api, thiet-ke-rest-api-spring-boot]
related: [spring-request-mapping-path-variable-request-param, spring-mvc-dispatcherservlet-request-flow, http-caching-cache-control-etag]
---

## Trả lời ngắn

**Content negotiation** là cách client và server **thoả thuận định dạng**. Client nói muốn nhận gì qua header **`Accept`** và nói mình gửi gì qua **`Content-Type`**. Phía Spring, **`produces`** khai báo định dạng method trả ra, **`consumes`** khai báo định dạng body nhận vào. Không khớp `Accept` thì server trả **`406 Not Acceptable`**; body sai `Content-Type` thì **`415 Unsupported Media Type`**.

## 1. Request và controller trông thế nào?

```http
POST /api/users
Content-Type: application/json      ← tôi gửi JSON
Accept: application/json            ← tôi muốn nhận JSON
```

```java
@PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE,
             produces = MediaType.APPLICATION_JSON_VALUE)
UserResponse create(@RequestBody CreateUserRequest req) { ... }
```

Không khai báo gì thì Spring chọn theo các `HttpMessageConverter` có trên classpath; với REST API chỉ có JSON, mặc định này đã đủ.

## 2. Spring chọn định dạng thế nào?

1. Đọc `Accept` (mặc định chỉ dùng header, không đoán theo đuôi URL).
2. Lọc theo `produces` của method, nếu có.
3. Tìm converter vừa ghi được kiểu trả về vừa ra định dạng đó: Jackson cho JSON; `jackson-dataformat-xml` có trên classpath thì thêm XML.
4. Không có converter nào khớp: **406**.

## 3. 406 và 415 khác nhau ra sao?

| Mã | Ai sai | Ví dụ |
|---|---|---|
| `406 Not Acceptable` | Định dạng client **muốn nhận** | `Accept: application/xml` mà server chỉ có JSON |
| `415 Unsupported Media Type` | Định dạng client **gửi lên** | Gửi `text/plain` vào endpoint `consumes = JSON` |

Lỗi hay gặp: client quên header `Content-Type: application/json` khi POST, nhận về 415.

## 4. Dùng `produces` để làm gì ngoài JSON/XML?

- **Hai biểu diễn cho cùng URL**: `produces = "text/csv"` cho xuất file, JSON cho màn hình.
- **Versioning theo media type**: `application/vnd.acme.v2+json`.

## Tóm tắt

- `Accept`: client muốn nhận gì; `Content-Type`: client gửi gì.
- `produces` lọc theo `Accept`, `consumes` lọc theo `Content-Type`.
- Không có định dạng ra phù hợp: 406; body sai định dạng: 415.
- API chỉ JSON thì mặc định đã đủ, chỉ khai báo khi có nhiều định dạng.

## Câu hỏi nối tiếp

- **Chọn định dạng theo đuôi URL (`/users/1.json`) được không?** Suffix pattern matching đã deprecated và tắt mặc định từ Spring 5.3 vì rủi ro bảo mật (RFD); dùng `Accept` hoặc tham số `?format=`.
- **Có cache phía trước thì cần gì?** Trả `Vary: Accept` để cache không trả nhầm XML cho client muốn JSON.
- **Spring Boot 4 serialize JSON bằng gì?** Jackson 3 (package `tools.jackson`); custom serializer viết cho Jackson 2 cần chuyển.
- **Bẫy:** "Lỗi 415 là do server hỏng." Thường client gửi thiếu hoặc sai `Content-Type`.
