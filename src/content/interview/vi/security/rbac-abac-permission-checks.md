---
title: "RBAC là gì, giới hạn ra sao, và vì sao nên kiểm permission thay vì role?"
level: mid
access: pro
order: 510
subtopic: authorization
tags: [rbac, abac, authorization, spring-security]
posts: [phan-quyen-rbac-sso-va-oauth2, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, idor-object-level-authorization, resource-server-jwt-validation-checklist]
---

## Trả lời ngắn

**RBAC** (phân quyền theo vai trò) gán quyền cho role, gán role cho user: dễ quản trị khi quyền theo chức danh. Code nên **kiểm permission** (`orders:refund`) **chứ không kiểm role** (`ADMIN`): thêm role mới hay đổi quyền của role chỉ là dữ liệu, không phải sửa và deploy lại code. RBAC **không diễn tả được điều kiện theo ngữ cảnh** như "chỉ sửa đơn của chi nhánh mình": lúc đó cần **ABAC** hoặc kiểm ownership.

## 1. Mô hình dữ liệu và cách kiểm?

`users ⟷ user_roles ⟷ roles ⟷ role_permissions ⟷ permissions`. Khi đăng nhập, gom permission của mọi role thành `GrantedAuthority`.

```java
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(Long orderId) { ... }
```

## 2. `hasRole` khác `hasAuthority` thế nào?

- **`hasRole('ADMIN')`** tự thêm tiền tố, thực chất kiểm authority `ROLE_ADMIN`.
- **`hasAuthority('ADMIN')`** kiểm đúng chuỗi `ADMIN`.

Lỗi kinh điển: lưu role là `ADMIN` rồi dùng `hasRole` → **luôn 403**.

## 3. RBAC không đủ thì sao?

- **Role explosion** (bùng nổ role): `MANAGER_HCM`, `MANAGER_HN_READONLY`… khi cố nhét ngữ cảnh vào role.
- **ABAC** quyết định theo thuộc tính user (phòng ban), tài nguyên (owner, trạng thái), môi trường (giờ, IP). Trong Spring: `@PreAuthorize("@orderPolicy.canEdit(authentication, #id)")` hoặc `AuthorizationManager` tuỳ biến.
- **Quy mô lớn**: policy engine (OPA, Cedar) hoặc ReBAC (OpenFGA, kiểu Google Zanzibar).

## 4. Permission để trong JWT hay tra mỗi request?

| Cách | Ưu | Nhược |
|---|---|---|
| Trong JWT | Không I/O | Thu hồi chậm tới khi token hết hạn, token phình |
| Tra theo user mỗi request | Cập nhật tức thì | Cần cache (Caffeine/Redis, TTL 1–5 phút, xoá khi đổi quyền) |

Thực tế: JWT chỉ chứa scope thô/role; **quyền chi tiết tra từ cache** ở service sở hữu dữ liệu. Tránh tra DB theo cặp (method, path) mỗi request mà không cache.

## Tóm tắt

- RBAC: quyền gán cho role, role gán cho user.
- Code kiểm permission, không kiểm role.
- `hasRole` tự thêm `ROLE_`.
- Điều kiện ngữ cảnh: ABAC hoặc kiểm ownership.

## Câu hỏi nối tiếp

- **Đổi quyền thì user đang đăng nhập bị ảnh hưởng ngay không?** Tuỳ nơi lưu quyền; nêu đánh đổi độ trễ thu hồi.
- **RBAC thay được kiểm ownership không?** Không; tách function-level (permission) khỏi object-level (ownership).
- **Mặc định nên là gì?** Deny-by-default: `anyRequest().authenticated()` hoặc `denyAll()` ở cuối cấu hình.
- **Bẫy:** "`if (user.isAdmin())` rải trong code là phân quyền." Khó audit, khó đổi, dễ sót.
