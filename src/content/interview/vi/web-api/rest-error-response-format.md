---
title: "Thiết kế format response lỗi thống nhất cho hệ thống nhiều service thế nào?"
level: senior
access: pro
order: 180
tags: [error-handling, rest, api-design]
posts: [thiet-ke-rest-api-spring-boot, rest-api-async-job-va-idempotency-key, dto-response-va-validation-rest-spring]
related: [http-status-codes-rest-api, bean-validation-request-dto, rest-api-versioning-breaking-changes]
---

## Trả lời ngắn

Dùng **Problem Details** (RFC 9457, `application/problem+json`) làm format chung: `type`, `title`, `status`, `detail`, `instance`, cộng trường mở rộng như **mã lỗi nghiệp vụ ổn định**, **`traceId`** và danh sách lỗi field. **HTTP status luôn phải đúng thật**; mã nghiệp vụ là hằng số có tài liệu để client switch, không phải chuỗi message. Áp dụng qua **thư viện/starter chung** và `@RestControllerAdvice` để mọi service giống nhau.

## 1. Một response lỗi trông thế nào?

```json
{
  "type": "https://errors.example.com/booking/room-unavailable",
  "title": "Room unavailable",
  "status": 409,
  "detail": "Room 204 is already booked for 2026-12-01",
  "instance": "/bookings",
  "code": "409003",
  "traceId": "4bf92f3577b34da6",
  "errors": [{"field": "checkIn", "message": "must be in the future"}]
}
```

Spring Boot 3 và 4 hỗ trợ sẵn qua `ProblemDetail` và `spring.mvc.problemdetails.enabled=true`.

## 2. Quy tắc quan trọng?

- **Không lộ nội bộ**: không stack trace, tên bảng, SQL; chi tiết nằm trong log, nối bằng `traceId`.
- **Mã nghiệp vụ 6 chữ số** (3 số đầu = HTTP status, 3 số sau = thứ tự): nhìn là biết nhóm, nhưng chỉ có giá trị khi prefix **luôn khớp status thật** (kiểm bằng test tự động). Mỗi mã một nghĩa, không tái sử dụng.
- **Message cho người dùng** tách khỏi `detail` kỹ thuật; i18n ở client dựa trên `code`.
- **Gateway/BFF** chuẩn hoá lỗi từ upstream, không chuyển nguyên lỗi nội bộ của service khác ra ngoài.

## 3. Sao không dùng envelope `{meta, data}` + `200` cho mọi thứ?

- Không chuẩn; client phải bóc `data` ở mọi chỗ.
- Dẫn tới **trả `200` cho cả lỗi**: phá retry, cache, alert, SLO đo theo status.

Bắt buộc dùng envelope thì HTTP status **vẫn phải đúng** và `statusCode` trong body không được lệch.

## Tóm tắt

- RFC 9457 Problem Details làm format chung.
- Status HTTP thật + mã nghiệp vụ ổn định + `traceId`.
- Không lộ stack trace, SQL.
- Starter chung + `@RestControllerAdvice` cho mọi service.

## Câu hỏi nối tiếp

- **Lỗi nào cần mã nghiệp vụ riêng?** Lỗi client cần xử lý khác nhau (hết phòng vs voucher hết hạn), không phải mọi exception.
- **Danh mục mã lỗi có phải hợp đồng không?** Có: thêm mã mới là non-breaking, đổi nghĩa mã cũ là breaking.
- **Báo client có nên retry?** Thêm `Retry-After` hoặc trường `retryable`.
- **Bẫy:** "Trả `exception.getMessage()` cho client." Vừa lộ chi tiết nội bộ vừa không ổn định để client dựa vào.
