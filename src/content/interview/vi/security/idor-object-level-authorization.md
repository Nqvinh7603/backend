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

Đây là lỗi IDOR: endpoint kiểm đăng nhập nhưng không kiểm đơn hàng thuộc về ai. Sửa bằng cách lọc query theo user ID lấy từ token.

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

## 1. `findById(124)` trả đơn cho bất kỳ ai đã đăng nhập

User A gửi `GET /orders/124` kèm token hợp lệ của mình. Spring Security cho qua vì A đã đăng nhập, rồi `findById(124)` lấy đúng đơn số 124 của B. Không dòng nào hỏi đơn này của ai.

```java
orderRepo.findById(id);                                   // lỗi: ai đổi id cũng xem được
orderRepo.findByIdAndOwnerId(id, currentUser.id())        // đúng: lọc theo chủ sở hữu
    .orElseThrow(NotFoundException::new);                 // trả 404, không lộ bản ghi
```

Với cách thứ hai, đơn của B không khớp điều kiện nên A nhận 404. `currentUser.id()` phải lấy từ token đã xác thực; lấy từ query string hay body thì A chỉ việc gửi ID của B.

## 2. Các endpoint hay thiếu kiểm tra chủ sở hữu

Endpoint xem chi tiết thường được soát trước. Khi review, tìm thêm ở:

- Endpoint sửa, xoá: `PUT /orders/{id}`, `DELETE /files/{id}`.
- ID nằm trong body: `{"accountId": 5}`.
- Query của hệ nhiều tenant thiếu điều kiện `tenant_id`.

## 3. Đổi ID sang UUID vẫn còn lỗi IDOR

UUID làm việc dò tuần tự 123, 124, 125 không còn tác dụng. Nhưng ID vẫn có thể lộ qua link chia sẻ, log hoặc email, và ai có nó thì vẫn mở được đơn. Dùng UUID cũng tốt, miễn là query vẫn lọc theo chủ sở hữu.

## Câu hỏi nối tiếp

- **Test thế nào?** Tạo user A và B, cho A gọi mọi endpoint với ID của B, mong đợi 404 hoặc 403.
- **Vì sao trả 404 thay vì 403?** 403 cho người gọi biết bản ghi đó có tồn tại.
- **Bẫy:** Thêm `hasRole('USER')` rồi coi như đã sửa. A và B cùng role này nên A vẫn đọc được đơn của B.
