---
title: "User đổi /orders/123 thành /orders/124 và xem được đơn người khác: lỗi gì, sửa thế nào?"
level: mid
access: pro
order: 520
subtopic: authorization
tags: [idor, authorization, owasp]
posts: [tan-cong-web-va-owasp-top-10, phan-quyen-rbac-sso-va-oauth2]
related: [rbac-abac-permission-checks, authentication-vs-authorization-401-403, owasp-top-10-spring-boot]
---

## Trả lời ngắn

Đó là **IDOR** (Insecure Direct Object Reference), hay **BOLA** trong OWASP API Top 10, thuộc nhóm **Broken Access Control**, đứng số 1 OWASP Top 10 cả bản 2021 lẫn 2025. Endpoint đã kiểm "được gọi API này" (`hasAuthority('orders:read')`) nhưng **thiếu kiểm "bản ghi này có thuộc về bạn không"**. Sửa: luôn **ràng buộc truy vấn theo danh tính lấy từ token**, không tin ID từ client.

## 1. Sửa thế nào?

```java
@GetMapping("/orders/{id}")
@PreAuthorize("hasAuthority('orders:read')")
public OrderDto get(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
    Long userId = Long.valueOf(jwt.getSubject());
    return orderRepo.findByIdAndOwnerId(id, userId)        // owner nằm trong WHERE
        .map(OrderDto::from)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

- **Điều kiện owner/tenant trong `WHERE`**, không load xong rồi so trong Java (dễ quên ở endpoint khác).
- **Trả 404** thay 403 để không lộ bản ghi tồn tại.
- **Logic phức tạp** (admin chi nhánh, người được chia sẻ): gom vào policy bean, `@PreAuthorize("@orderPolicy.canRead(authentication, #id)")`.
- **Multi-tenant**: Hibernate `@TenantId`/filter hoặc PostgreSQL Row-Level Security làm lưới an toàn tầng dưới.

## 2. IDOR hay ẩn ở đâu?

- **Endpoint con**: `/orders/{id}/invoice`, `/attachments/{fileId}`.
- **Body PUT/PATCH** chứa `ownerId`/`userId`: **mass assignment** cho phép đổi chủ sở hữu. Dùng DTO riêng, không bind thẳng entity.
- **GraphQL resolver lồng nhau**, export CSV, job bất đồng bộ nhận ID.

## 3. Đổi sang UUID có giải quyết không?

UUID ngẫu nhiên làm **khó đoán** ID, nhưng ID vẫn lộ qua URL, log, email chia sẻ. Chỉ là giảm thiểu, **không thay được kiểm quyền**.

## Tóm tắt

- IDOR/BOLA: thiếu kiểm quyền mức bản ghi.
- Ràng buộc owner/tenant ngay trong câu query.
- Trả 404 cho tài nguyên không thuộc về mình.
- UUID không thay được kiểm quyền.

## Câu hỏi nối tiếp

- **Phát hiện IDOR có hệ thống?** Test tích hợp với hai user A/B: A gọi tài nguyên của B phải nhận 404; đưa vào CI cho mọi endpoint.
- **Function-level khác object-level ra sao?** Function-level: được gọi endpoint không; object-level: được đụng bản ghi này không.
- **Phát hiện kẻ dò ID?** Log và cảnh báo khi một user nhận nhiều 404/403 liên tiếp trên ID tuần tự.
- **Bẫy:** "Ẩn nút trên UI là đủ." Kẻ tấn công gọi API trực tiếp.
