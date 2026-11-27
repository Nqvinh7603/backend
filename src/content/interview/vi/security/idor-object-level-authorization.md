---
title: "User đổi /orders/123 thành /orders/124 và xem được đơn người khác: lỗi gì, sửa thế nào?"
level: mid
access: pro
order: 100
tags: [idor, authorization, owasp]
posts: [tan-cong-web-va-owasp-top-10, phan-quyen-rbac-sso-va-oauth2]
related: [rbac-abac-permission-checks, authentication-vs-authorization-401-403, owasp-top-10-spring-boot]
---

## Trả lời ngắn

Đó là IDOR (Insecure Direct Object Reference), hay BOLA trong OWASP API Top 10 — thuộc nhóm Broken Access Control, đứng số 1 OWASP Top 10 cả bản 2021 lẫn 2025. Endpoint đã kiểm "được gọi API này" (`hasAuthority('orders:read')`) nhưng thiếu kiểm "bản ghi này có thuộc về bạn không". Sửa bằng cách luôn ràng buộc truy vấn theo danh tính người gọi lấy từ token, không bao giờ tin ID từ client.

## Giải thích sâu

### Cách sửa

```java
@GetMapping("/orders/{id}")
@PreAuthorize("hasAuthority('orders:read')")
public OrderDto get(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
    Long userId = Long.valueOf(jwt.getSubject());
    return orderRepo.findByIdAndOwnerId(id, userId)       // ràng buộc trong query
        .map(OrderDto::from)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

- Đưa điều kiện owner/tenant vào câu `WHERE`, không phải load xong rồi so trong Java (dễ quên ở endpoint khác).
- Trả 404 thay vì 403 để không lộ sự tồn tại của bản ghi.
- Với logic phức tạp (admin chi nhánh, người được chia sẻ), gom vào một policy bean: `@PreAuthorize("@orderPolicy.canRead(authentication, #id)")`.
- Multi-tenant: Hibernate `@TenantId`/filter hoặc PostgreSQL Row-Level Security làm lưới an toàn ở tầng dưới.

### Những nơi IDOR hay ẩn

- Endpoint con: `/orders/{id}/invoice`, `/attachments/{fileId}`.
- Body của PUT/PATCH chứa `ownerId` hoặc `userId` — mass assignment cho phép đổi chủ sở hữu. Dùng DTO riêng, không bind thẳng entity.
- GraphQL resolver lồng nhau, export CSV, job bất đồng bộ nhận ID.

### UUID có giải quyết không?

UUID ngẫu nhiên làm khó đoán ID, nhưng ID vẫn lộ qua URL, log, email chia sẻ. Đó chỉ là giảm thiểu, không thay được kiểm quyền.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Làm sao phát hiện IDOR có hệ thống?" → test tích hợp với hai user A/B, A gọi tài nguyên của B phải nhận 404; đưa vào CI cho mọi endpoint.
- Ý ghi điểm: phân biệt function-level authorization và object-level authorization rõ ràng.
- Nhắc log và alert khi một user nhận nhiều 404/403 liên tiếp trên ID tuần tự — dấu hiệu enumeration.
- **Hiểu lầm thường gặp:** "Ẩn nút trên UI là đủ" — kẻ tấn công gọi API trực tiếp.
