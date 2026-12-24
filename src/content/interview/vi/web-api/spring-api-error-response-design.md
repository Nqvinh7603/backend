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

Lỗi theo chuẩn **RFC 9457 (Problem Details)**, thêm **`code` ổn định** cho máy đọc và **`traceId`** để tra log. **Không trả stack trace**.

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

## 1. Một error response trông thế nào?

Giống phiếu báo lỗi ở trạm bảo hành: có mã lỗi để thợ tra, có mô tả cho khách đọc, có số phiếu để tìm hồ sơ.

```json
{ "type": "https://errors.acme.vn/order-out-of-stock", "status": 409,
  "detail": "Sản phẩm SKU-123 chỉ còn 2",
  "code": "ORDER_OUT_OF_STOCK", "traceId": "4bf92f3577b34da6" }
```

## 2. Vì sao không trả stack trace?

- **Lộ nội bộ**: tên bảng, câu SQL, phiên bản thư viện, có ích cho kẻ tấn công.
- **Vô ích với người dùng**: họ không đọc được.
- **Dùng `traceId`**: chi tiết nằm trong log, tìm bằng id này.

Spring Boot mặc định không trả stack trace; đừng bật lên trên production.

## 3. Hệ nhiều service cần gì?

- **Danh sách mã lỗi chung**, có tài liệu; đổi câu chữ không làm vỡ client.
- **Gateway chuyển lỗi của service phía sau** thành lỗi có nghĩa với client, giữ `traceId`.
- Dùng **`ProblemDetail`** của Spring, thêm `code`, `traceId` bằng `setProperty(...)`.

## Câu hỏi nối tiếp

- **Đa ngôn ngữ làm ở đâu?** Ở client theo `code`, hoặc server theo `Accept-Language`.
- **API đăng nhập báo lỗi thế nào?** Cùng một thông báo cho "không có user" và "sai mật khẩu".
- **Bẫy:** "Trả chi tiết exception để frontend debug nhanh." Debug bằng `traceId` và log.
