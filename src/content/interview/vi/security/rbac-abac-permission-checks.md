---
title: "RBAC là gì, giới hạn ra sao, và vì sao nên kiểm permission thay vì role?"
level: mid
access: pro
order: 90
tags: [rbac, abac, authorization, spring-security]
posts: [phan-quyen-rbac-sso-va-oauth2, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, idor-object-level-authorization, resource-server-jwt-validation-checklist]
---

## Trả lời ngắn

RBAC gán quyền cho role, gán role cho user — dễ quản trị khi quyền theo chức danh. Code nên kiểm permission (`orders:refund`) chứ không kiểm role (`ADMIN`): thêm role mới hay đổi quyền của role chỉ là dữ liệu, không phải sửa và deploy lại code. Giới hạn của RBAC là không diễn tả được điều kiện theo ngữ cảnh như "chỉ sửa đơn của chi nhánh mình" — lúc đó cần ABAC hoặc kiểm ownership.

## Giải thích sâu

### Mô hình

`users ⟷ user_roles ⟷ roles ⟷ role_permissions ⟷ permissions`. Khi đăng nhập, gom permission của mọi role thành `GrantedAuthority`.

```java
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(Long orderId) { ... }
```

### `hasRole` và `hasAuthority`

`hasRole('ADMIN')` tự thêm tiền tố, thực chất kiểm authority `ROLE_ADMIN`. `hasAuthority('ADMIN')` kiểm đúng chuỗi `ADMIN`. Lỗi kinh điển: lưu role là `ADMIN` rồi dùng `hasRole` → luôn 403.

### Giới hạn RBAC và ABAC

- **Role explosion**: `MANAGER_HCM`, `MANAGER_HN_READONLY`... khi cố nhét ngữ cảnh vào role.
- **ABAC** quyết định dựa trên thuộc tính user (phòng ban), tài nguyên (owner, trạng thái), môi trường (giờ, IP). Trong Spring: `@PreAuthorize("@orderPolicy.canEdit(authentication, #id)")` hoặc `AuthorizationManager` tùy biến. Quy mô lớn dùng policy engine (OPA, Cedar) hoặc ReBAC (OpenFGA, kiểu Google Zanzibar).

### Permission trong JWT hay tra mỗi request?

- Trong JWT: không I/O, nhưng quyền thu hồi chậm tới khi token hết hạn và token phình to.
- Tra theo user mỗi request: cập nhật tức thì, nhưng cần cache (Caffeine/Redis, TTL 1–5 phút, xoá cache khi đổi quyền).
- Thực tế: JWT chỉ chứa scope thô/role; quyền chi tiết tra từ cache ở service sở hữu dữ liệu. Tránh kiểm permission theo cặp (method, path) trong DB mỗi request mà không cache — DB thành nút cổ chai và path pattern dễ lệch với route thật.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Đổi quyền thì user đang đăng nhập có bị ảnh hưởng ngay không?" → phụ thuộc nơi lưu quyền; nêu trade-off độ trễ thu hồi.
- Ý ghi điểm: tách function-level (permission) khỏi object-level (ownership) — RBAC không thay được kiểm ownership.
- Nhắc deny-by-default: `anyRequest().authenticated()` hoặc `denyAll()` ở cuối cấu hình.
- **Hiểu lầm thường gặp:** "`if (user.isAdmin())` rải trong code là phân quyền" — khó audit, khó đổi, dễ sót.
