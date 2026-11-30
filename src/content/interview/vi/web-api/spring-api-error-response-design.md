---
title: "Thiết kế error response cho hệ thống nhiều service thế nào, và vì sao không trả stack trace cho client?"
level: senior
access: pro
order: 300
subtopic: rest-design
tags: [error-handling, problem-details, api-design, security]
posts: [xu-ly-loi-spring-boot, thiet-ke-rest-api-spring-boot, rest-api-async-job-va-idempotency-key, dto-response-va-validation-rest-spring]
related: [spring-restcontrolleradvice-exception-handling, servlet-filter-vs-handlerinterceptor, http-status-codes-rest-api, bean-validation-request-dto]
---

## Trả lời ngắn

Chuẩn hoá theo **RFC 9457 (Problem Details)**: `type`, `title`, `status`, `detail`, `instance`, thêm **`code` ổn định** cho máy đọc (`ORDER_OUT_OF_STOCK`), **`traceId`** để tra log và `errors` cho lỗi validate. Client dựa vào `code`, không parse `message`. **Không trả stack trace**: nó lộ thông tin nội bộ và chẳng giúp gì người dùng.

## 1. Một error response trông thế nào?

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

## 2. Vì sao không trả stack trace?

- **Lộ nội bộ**: tên bảng, câu SQL, version thư viện, đường dẫn file, có ích cho kẻ tấn công.
- **Vô ích với người dùng**: họ không đọc được.
- **Thay bằng `traceId`**: chi tiết nằm trong log, nối với response qua id này.

Spring Boot mặc định `server.error.include-stacktrace=never` và `include-message=never`; đừng bật lên trên production.

## 3. Hệ nhiều service cần quyết định gì?

- **Catalog error code** dùng chung, prefix theo domain, có tài liệu và version; đổi `message` không làm vỡ client.
- **Phân loại**: 4xx client sửa được; 5xx lỗi hệ thống, chỉ trả message chung chung.
- **Không chuyển nguyên lỗi downstream**: gateway/BFF ánh xạ lỗi của service C thành lỗi có nghĩa với client, giữ `traceId` qua header W3C `traceparent`.
- **Gợi ý retry**: `Retry-After`, hoặc 503 (thử lại được) khác 409 (không nên thử lại).

## 4. Code phía server tổ chức sao?

Mỗi exception nghiệp vụ mang sẵn **`ErrorCode`** (enum có status và title). `@RestControllerAdvice` chỉ việc chuyển đổi, nên thêm lỗi mới không cần thêm handler.

## Tóm tắt

- Theo RFC 9457, thêm `code` ổn định và `traceId`.
- Client đọc `code`, không parse `message`.
- Không trả stack trace hay message exception hệ thống.
- Gateway ánh xạ lỗi downstream, giữ trace id.

## Câu hỏi nối tiếp

- **Đa ngôn ngữ làm ở đâu?** Ở client theo `code`, hoặc server dùng `MessageSource` theo `Accept-Language`.
- **API đăng nhập trả lỗi thế nào?** Cùng một thông báo cho "không có user" và "sai mật khẩu", tránh user enumeration (dò tài khoản tồn tại).
- **Giữ hợp đồng lỗi giữa các service?** Định nghĩa trong OpenAPI và có contract test.
- **Tự viết `record ErrorResponse` hay dùng `ProblemDetail`?** Ưu tiên `ProblemDetail` (Spring 6+): đã theo RFC 9457, `instance` thay cho field `path`; thêm `code`, `traceId`, `timestamp` bằng `setProperty(...)`. Record tự viết chỉ hợp khi hợp đồng lỗi cũ đã có client dùng.
- **Sao không bọc mọi response trong `{meta, data}` và luôn trả `200`?** Phá retry, cache, cảnh báo và SLO vốn đo theo HTTP status; bắt buộc dùng envelope thì status thật vẫn phải đúng.
- **Bẫy:** "Trả chi tiết exception cho frontend debug nhanh." Debug dùng `traceId` và log tập trung; lộ stack trace là lỗi cấu hình bảo mật trong OWASP Top 10.

::::deep[Log và đo lỗi]
Log lỗi 4xx ở mức thấp (INFO/DEBUG) để không nhiễu cảnh báo: đó thường là client gửi sai. Tỉ lệ 5xx mới là SLI (chỉ số chất lượng dịch vụ) đáng cảnh báo. Gắn `code` làm tag metric được vì catalog có số giá trị hữu hạn.
::::

::::deep[Bật ProblemDetail, lỗi validate và mã lỗi dạng số]
- Spring Boot 3 và 4 bật sẵn handler theo RFC 9457 bằng `spring.mvc.problemdetails.enabled=true`; lỗi validate thêm mảng `errors: [{"field": "checkIn", "message": "must be in the future"}]`.
- Có team dùng **mã nghiệp vụ 6 chữ số** (3 số đầu = HTTP status, 3 số sau = thứ tự, ví dụ `409003`). Chỉ có giá trị khi prefix **luôn khớp status thật**, kiểm bằng test tự động; mỗi mã một nghĩa, không tái sử dụng.
- Danh mục mã lỗi là **hợp đồng**: thêm mã mới là non-breaking, đổi nghĩa mã cũ là breaking.
- Chỉ đặt mã riêng cho lỗi client cần xử lý khác nhau (hết phòng khác voucher hết hạn), không phải mọi exception.
- Dùng chung qua một starter nội bộ để mọi service trả cùng một format.
::::
