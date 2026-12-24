---
title: "User đổi /orders/123 thành /orders/124 và xem được đơn người khác: lỗi gì, sửa thế nào?"
level: mid
access: pro
order: 530
subtopic: authorization
tags: [idor, authorization, owasp]
posts: [tan-cong-web-va-owasp-top-10, phan-quyen-rbac-sso-va-oauth2]
related: [rbac-abac-permission-checks, authentication-vs-authorization-401-403, owasp-top-10-spring-boot]
quiz:
  question: "`GET /orders/{id}` yêu cầu đăng nhập rồi gọi `findById(id)`. User A đổi id thành đơn của user B và xem được. Cách sửa đúng là gì?"
  options:
    - "Đổi id sang UUID để không đoán được"
    - "Ẩn link tới đơn của người khác trên UI"
    - "Ràng buộc query theo owner: `findByIdAndOwnerId(id, userId)`"
    - "Thêm kiểm tra role `USER` bằng `@PreAuthorize`"
  answer: 2
  why: "IDOR là thiếu kiểm tra object-level: endpoint kiểm được gọi API nhưng không kiểm bản ghi có phải của bạn. UUID hay ẩn UI chỉ làm khó đoán, không thay được kiểm quyền; kiểm role vẫn chỉ là function-level."
  wrong:
    - "UUID chỉ khó đoán. Id lộ qua link, log hay một API khác là vẫn mở được đơn của người khác."
    - "Không cần link nào cả: gõ thẳng URL hay gọi API bằng curl là tới được endpoint."
    - "A và B đều có role `USER` nên kiểm tra này luôn qua. Nó không cho biết đơn thuộc về ai."
---

## Trả lời ngắn

Đó là **IDOR**: endpoint kiểm "được gọi API" nhưng **quên kiểm "bản ghi này có phải của bạn"**. Sửa bằng cách **lọc theo user trong token** ngay trong query.

```mermaid
flowchart TD
  R["GET /orders/124"] --> F{"Có orders:read?"}
  F -->|"không"| D["403 Forbidden"]
  F -->|"có"| O{"Đơn thuộc user<br/>trong token?"}
  O -->|"không"| N["404 Not Found"]
  O -->|"có"| OK["Trả đơn hàng"]
```

**3 ý phải nói:**

1. Kiểm quyền theo từng bản ghi, không chỉ theo endpoint.
2. Không tin ID gửi từ client.
3. UUID không thay được kiểm quyền.

## 1. Sửa thế nào?

Giống tủ đồ có số: biết số tủ người khác không có nghĩa được mở; bảo vệ phải kiểm chìa khoá khớp đúng tủ của bạn.

```java
orderRepo.findById(id);                                   // lỗi: ai đổi id cũng xem được
orderRepo.findByIdAndOwnerId(id, currentUser.id())        // đúng: lọc theo chủ sở hữu
    .orElseThrow(NotFoundException::new);                 // trả 404, không lộ bản ghi
```

## 2. IDOR hay ẩn ở đâu?

- Endpoint sửa, xoá: `PUT /orders/{id}`, `DELETE /files/{id}`.
- Tham số trong body: `{"accountId": 5}`.
- Hệ nhiều tenant thiếu điều kiện `tenant_id`.

## 3. Đổi sang UUID có giải quyết không?

Không. UUID chỉ làm khó đoán; ID lộ qua link, log hoặc email thì vẫn xem được. Phải kiểm quyền thật trên server.

## Câu hỏi nối tiếp

- **Test thế nào?** Tạo hai user A, B; A gọi mọi endpoint với ID của B, mong đợi 404 hoặc 403.
- **Vì sao trả 404 chứ không 403?** Để không xác nhận bản ghi có tồn tại.
- **Bẫy:** "Đã kiểm role USER nên an toàn." Đó là kiểm theo chức năng; IDOR thiếu kiểm theo bản ghi.
