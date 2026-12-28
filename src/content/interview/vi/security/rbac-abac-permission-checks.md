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

RBAC gán permission cho role, rồi gán role cho user. Code nên kiểm permission (`orders:refund`) thay vì tên role (`ADMIN`), để khi đổi quyền chỉ cần sửa dữ liệu.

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

## 1. Thêm role `SUPPORT` mà không sửa code

Bộ phận hỗ trợ cần quyền hoàn tiền. Nếu code đang viết `hasRole('ADMIN')`, bạn phải tìm mọi chỗ có dòng đó, sửa rồi deploy lại. Nếu code kiểm permission, bạn chỉ thêm một dòng nối `SUPPORT` với `orders:refund` vào bảng `role_permissions`.

```java
// users → roles → permissions, gom thành GrantedAuthority khi đăng nhập
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(long orderId) { ... }
```

## 2. RBAC không phân biệt được đơn của chi nhánh nào

Quản lý chi nhánh A và chi nhánh B có cùng role, cùng permission `orders:refund`. Quy định "chỉ duyệt đơn của chi nhánh mình" lại phụ thuộc vào `branch_id` của cả user lẫn đơn hàng, nên RBAC không diễn đạt được.

Phần này cần ABAC, tức là quyết định theo thuộc tính. Cách đơn giản nhất là đưa điều kiện `branch_id` vào câu query lấy đơn: đơn của chi nhánh khác thì không tìm thấy.

## 3. Lưu permission trong JWT hay tra lại mỗi request

Permission nằm trong JWT thì API không phải gọi DB, nhưng người vừa bị thu quyền vẫn dùng được token cũ tới khi hết hạn. Tra theo từng request thì thu hồi nhanh hơn, đổi lại phải thêm cache 1–5 phút và quyền cũ còn hiệu lực trong thời gian đó.

Với thao tác nhạy cảm như hoàn tiền, nên tra lại. JWT hợp với quyền ít thay đổi và token sống ngắn.

## Câu hỏi nối tiếp

- **`hasRole` khác `hasAuthority` gì?** `hasRole('ADMIN')` tự thêm tiền tố, kiểm `ROLE_ADMIN`; `hasAuthority` so đúng chuỗi bạn viết.
- **Kiểm quyền ở controller hay service?** Ở service, để mọi đường gọi đều bị kiểm.
- **Bẫy:** Có permission `orders:refund` rồi mà quên kiểm chi nhánh thì quản lý chi nhánh A vẫn hoàn được tiền cho đơn của chi nhánh B.
