---
title: "Thiết kế error response cho hệ thống nhiều service thế nào, và vì sao không trả stack trace cho client?"
level: senior
access: pro
order: 180
tags: [error-handling, problem-details, api-design, security]
posts: [xu-ly-loi-spring-boot]
related: [spring-restcontrolleradvice-exception-handling, servlet-filter-vs-handlerinterceptor]
---

## Trả lời ngắn

Chuẩn hoá theo RFC 9457 (Problem Details): `type`, `title`, `status`, `detail`, `instance`, kèm field mở rộng như `code` ổn định cho máy đọc (`ORDER_OUT_OF_STOCK`), `traceId` để tra log, và `errors` cho lỗi validate. Client dựa vào `code`, không parse `message`. Không trả stack trace hay message của exception hệ thống vì lộ thông tin nội bộ (tên bảng, câu SQL, version thư viện, đường dẫn) cho kẻ tấn công, và vì message đó không có ích cho người dùng; chi tiết chỉ nằm trong log, nối với response qua `traceId`.

## Giải thích sâu

```json
{
  "type": "https://errors.acme.vn/order-out-of-stock",
  "title": "Out of stock",
  "status": 409,
  "detail": "Sản phẩm SKU-123 chỉ còn 2",
  "code": "ORDER_OUT_OF_STOCK",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

Các quyết định thiết kế trong hệ nhiều service:

- **Catalog error code** dùng chung, có prefix theo domain, được document và versioning; đổi `message` không làm vỡ client.
- **Phân loại** 4xx (client sửa được) và 5xx (hệ thống). Lỗi 5xx chỉ trả message chung chung.
- **Lan truyền qua service:** service B không chuyển nguyên lỗi của service C ra ngoài. Gateway/BFF ánh xạ lỗi downstream thành lỗi có nghĩa với client, giữ `traceId` qua header W3C `traceparent`.
- **Retryable hay không:** thêm gợi ý (`Retry-After`, hoặc 503 vs 409) để client quyết định retry.
- **Bảo mật:** `server.error.include-stacktrace=never`, `include-message=never` (mặc định của Boot); tránh trả "user không tồn tại" và "sai mật khẩu" khác nhau ở API đăng nhập (user enumeration).

Trong code, mỗi exception nghiệp vụ mang sẵn `ErrorCode` (enum có status + title), advice chỉ việc chuyển đổi. Như vậy thêm lỗi mới không cần thêm handler.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: i18n message làm ở đâu? Ở client theo `code`, hoặc server dùng `MessageSource` theo `Accept-Language`.
- Ý ghi điểm Senior: định nghĩa error contract trong OpenAPI và có contract test giữa các service.
- Log lỗi 4xx ở mức thấp để tránh nhiễu cảnh báo; theo dõi tỉ lệ 5xx làm SLI.
- **Hiểu lầm thường gặp:** "trả chi tiết exception giúp frontend debug nhanh". Debug dùng `traceId` + log tập trung; lộ stack trace là lỗ hổng OWASP (security misconfiguration).
