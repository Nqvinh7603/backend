---
title: "RBAC là gì, giới hạn ra sao, và vì sao nên kiểm permission thay vì role?"
level: mid
access: pro
order: 510
subtopic: authorization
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
---

## Trả lời ngắn

**RBAC** gán quyền cho role, gán role cho user. Code nên **kiểm permission** (`orders:refund`) **chứ không kiểm role** (`ADMIN`), để đổi quyền chỉ là đổi dữ liệu. Điều kiện theo ngữ cảnh ("chỉ đơn của chi nhánh mình") thì RBAC không diễn tả được: cần **ABAC** hoặc kiểm ownership.

```mermaid
flowchart TD
  U["User"] --> R["Role: STORE_MANAGER"]
  R --> P["Permission: orders:refund"]
  P --> C["hasAuthority orders:refund"]
  C --> A{"Đơn cùng chi nhánh?<br/>ABAC, ownership"}
```

**3 ý phải nói:**

1. **`users → roles → permissions`**; khi đăng nhập gom permission thành `GrantedAuthority`, code chỉ hỏi **`hasAuthority`**.
2. **`hasRole('ADMIN')` tự thêm tiền tố `ROLE_`**; kiểm role trong code thì thêm role mới là phải deploy lại.
3. Permission để **trong JWT** thì không I/O nhưng **thu hồi chậm**; **tra mỗi request** thì tức thì nhưng cần cache (TTL 1–5 phút).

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

## Câu hỏi nối tiếp

- **Đổi quyền thì user đang đăng nhập bị ảnh hưởng ngay không?** Tuỳ nơi lưu quyền; nêu đánh đổi độ trễ thu hồi.
- **RBAC thay được kiểm ownership không?** Không; tách function-level (permission) khỏi object-level (ownership).
- **Mặc định nên là gì?** Deny-by-default: `anyRequest().authenticated()` hoặc `denyAll()` ở cuối cấu hình.
- **Bẫy:** "`if (user.isAdmin())` rải trong code là phân quyền." Khó audit, khó đổi, dễ sót.
