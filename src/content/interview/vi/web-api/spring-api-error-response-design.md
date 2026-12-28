---
status: hidden
title: "Thiết kế error response cho hệ thống nhiều service thế nào, và vì sao không trả stack trace cho client?"
level: senior
access: pro
order: 300
subtopic: rest-design
tags: [error-handling, problem-details, api-design, security]
posts: [xu-ly-loi-spring-boot, thiet-ke-rest-api-spring-boot, rest-api-async-job-va-idempotency-key, dto-response-va-validation-rest-spring]
related: [spring-restcontrolleradvice-exception-handling, servlet-filter-vs-handlerinterceptor, http-status-codes-rest-api, bean-validation-request-dto]
quiz:
  question: "App mobile cần hiện thông báo riêng khi đơn bị lỗi hết hàng. Client nên dựa vào gì trong error response?"
  options:
    - "Parse chuỗi `message` để tìm chữ hết hàng"
    - "Chỉ status `409`, vì status đủ phân biệt mọi lỗi"
    - "Field `code` ổn định như `ORDER_OUT_OF_STOCK`"
    - "Stack trace trong body để biết exception nào bị ném"
  answer: 2
  why: "`code` là hợp đồng ổn định cho máy đọc; `message` có thể đổi câu chữ hay ngôn ngữ bất cứ lúc nào. Một status như `409` gom nhiều lỗi khác nhau, còn stack trace thì không bao giờ trả cho client."
  wrong:
    - "`message` viết cho người đọc: đổi câu chữ hoặc dịch sang ngôn ngữ khác là logic của client hỏng."
    - "Một `409` gom nhiều loại xung đột, ví dụ hết hàng, trùng đơn, sai version. Status không tách được chúng."
    - "Stack trace lộ cấu trúc nội bộ nên không trả cho client. Tên exception cũng đổi theo mỗi lần refactor."
---

## Trả lời ngắn

Body lỗi theo chuẩn RFC 9457 (Problem Details), thêm field `code` ổn định cho máy đọc và `traceId` để tra log. Stack trace chỉ ghi vào log, không trả cho client.

```mermaid
flowchart TD
  X["exception nghiệp vụ<br/>mang ErrorCode"] --> A["@RestControllerAdvice"]
  A --> P["ProblemDetail RFC 9457"]
  P --> M["code ổn định cho máy"]
  P --> T["traceId để tra log"]
  A -->|"stack trace"| L["chỉ ghi vào log"]
```

**3 ý phải nói:**

1. Body theo RFC 9457.
2. Client dựa vào `code`.
3. Stack trace chỉ nằm trong log.

## 1. Client rẽ nhánh theo `code`, người dùng đọc `detail`

App mobile nhận `409` khi đặt hàng. Chỉ nhìn status thì app không biết là hết hàng hay trùng đơn, nên body phải nói rõ:

```json
{ "type": "https://errors.acme.vn/order-out-of-stock", "status": 409,
  "detail": "Sản phẩm SKU-123 chỉ còn 2",
  "code": "ORDER_OUT_OF_STOCK", "traceId": "4bf92f3577b34da6" }
```

App so `code` với `ORDER_OUT_OF_STOCK` để hiện đúng màn hình. `detail` dành cho người đọc, đổi chữ hay dịch đều không làm hỏng app.

## 2. Stack trace làm lộ tên bảng, câu SQL và phiên bản thư viện

Kẻ tấn công đọc stack trace là biết hệ thống dùng thư viện nào, bản nào, rồi tìm lỗ hổng đã công bố của bản đó. Người dùng thì không cần nó.

Khách báo lỗi chỉ cần gửi `traceId`, bạn tìm id này trong log là thấy đủ exception. Spring Boot mặc định không trả stack trace, đừng bật lên ở production.

## 3. Nhiều service dùng chung một danh sách `code`

Nếu service đơn hàng trả `OUT_OF_STOCK` còn service kho trả `NO_STOCK` cho cùng một lỗi, client phải xử lý cả hai. Vì vậy cần một danh sách mã lỗi chung, có tài liệu, và không đổi nghĩa mã đã phát hành.

Gateway chuyển lỗi của service phía sau thành lỗi client hiểu được và giữ nguyên `traceId`. Trong Spring, `@RestControllerAdvice` trả về `ProblemDetail`, thêm `code` và `traceId` bằng `setProperty(...)`.

## Câu hỏi nối tiếp

- **Dịch thông báo lỗi ở đâu?** Ở client theo `code`, hoặc ở server theo header `Accept-Language`.
- **API đăng nhập báo lỗi thế nào?** Trả cùng một thông báo cho user không tồn tại và sai mật khẩu, để không ai dò được tài khoản.
- **Bẫy:** Trả chi tiết exception cho frontend dễ debug thì ai gọi API cũng đọc được. Có `traceId` là đủ tìm ra log.
