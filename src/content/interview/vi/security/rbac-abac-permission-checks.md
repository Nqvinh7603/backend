---
title: "RBAC là gì, giới hạn ra sao, và vì sao nên kiểm permission thay vì role?"
level: mid
access: pro
order: 520
subtopic: authorization
tier: extended
tags: [rbac, abac, authorization, spring-security]
posts: [phan-quyen-rbac-sso-va-oauth2, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, idor-object-level-authorization, resource-server-jwt-validation-checklist]
quiz:
  question: "Code rải `hasRole('ADMIN')` khắp nơi. Công ty muốn thêm role `SUPPORT` được phép hoàn tiền. Thiết kế nào tốt hơn?"
  options:
    - "Thêm `SUPPORT` vào mọi chỗ đang kiểm `ADMIN`"
    - "Kiểm permission `orders:refund`, gán permission cho role trong dữ liệu"
    - "Cho nhân viên `SUPPORT` dùng chung tài khoản admin"
    - "Gộp `SUPPORT` vào `ADMIN` để khỏi phải sửa code"
  answer: 1
  why: "Kiểm permission thì thêm role chỉ là đổi dữ liệu `roles → permissions`, không phải deploy lại. Kiểm role trong code buộc sửa mọi chỗ mỗi lần đổi chính sách."
  wrong:
    - "Vậy là `SUPPORT` làm được mọi việc của admin chứ không riêng hoàn tiền, và mỗi role mới lại phải sửa code."
    - "Dùng chung tài khoản thì support có toàn quyền admin, và audit log không còn biết ai đã làm gì."
    - "Support chỉ cần hoàn tiền mà lại có toàn quyền admin: trái nguyên tắc quyền tối thiểu."
---

## Trả lời ngắn

**RBAC** gán quyền cho role, gán role cho user. Code nên **kiểm permission** (`orders:refund`) **chứ không kiểm role** (`ADMIN`), để đổi quyền chỉ là đổi dữ liệu.

```mermaid
flowchart TD
  U["User"] --> R["Role: STORE_MANAGER"]
  R --> P["Permission: orders:refund"]
  P --> C["hasAuthority orders:refund"]
  C --> A{"Đơn cùng chi nhánh?<br/>ABAC, ownership"}
```

**3 ý phải nói:**

1. Dùng `hasAuthority`, không rải `hasRole`.
2. Điều kiện theo ngữ cảnh cần ABAC.
3. Permission trong JWT thì thu hồi chậm.

## 1. Mô hình dữ liệu và cách kiểm?

Giống thẻ nhân viên: thẻ ghi "được hoàn tiền" (permission), không ghi "là quản lý" (role). Thêm vị trí mới chỉ cần in thẻ với đúng quyền.

```java
// users → roles → permissions, gom thành GrantedAuthority khi đăng nhập
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(long orderId) { ... }
```

Thêm role `SUPPORT` được hoàn tiền: chỉ thêm dòng vào bảng `role_permissions`, không sửa code.

## 2. RBAC không đủ thì sao?

"Chỉ được duyệt đơn của chi nhánh mình" phụ thuộc thuộc tính của user và bản ghi: dùng **ABAC** (theo thuộc tính) hoặc kiểm chủ sở hữu ngay trong query.

## 3. Permission để trong JWT hay tra mỗi request?

| Cách | Ưu | Nhược |
|---|---|---|
| Trong JWT | không gọi DB | thu hồi phải chờ token hết hạn |
| Tra mỗi request | đổi là có hiệu lực ngay | cần cache 1–5 phút |

## Câu hỏi nối tiếp

- **`hasRole` khác `hasAuthority` gì?** `hasRole('ADMIN')` tự thêm tiền tố, kiểm `ROLE_ADMIN`.
- **Kiểm quyền ở controller hay service?** Service, để mọi đường gọi đều bị kiểm.
- **Bẫy:** "Kiểm role trong code là đủ linh hoạt." Mỗi lần đổi chính sách lại phải sửa code và deploy.
