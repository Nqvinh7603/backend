---
title: "User đổi /orders/123 thành /orders/124 và xem được đơn người khác: lỗi gì, sửa thế nào?"
level: mid
access: pro
order: 520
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
---

## Trả lời ngắn

Đó là **IDOR** (hay **BOLA**), thuộc **Broken Access Control**, số 1 OWASP Top 10: endpoint kiểm "được gọi API" nhưng **quên kiểm "bản ghi này của bạn không"**. Sửa bằng cách **ràng buộc query theo danh tính trong token**.

```mermaid
flowchart TD
  R["GET /orders/124"] --> F{"Có orders:read?"}
  F -->|"không"| D["403 Forbidden"]
  F -->|"có"| O{"Đơn thuộc user<br/>trong token?"}
  O -->|"không"| N["404 Not Found"]
  O -->|"có"| OK["Trả đơn hàng"]
```

**3 ý phải nói:**

1. **Function-level** (được gọi endpoint) khác **object-level** (được đụng bản ghi); IDOR là thiếu tầng thứ hai.
2. Đặt **owner/tenant ngay trong `WHERE`** (`findByIdAndOwnerId`), không tin ID từ client; trả **404** để không lộ bản ghi tồn tại.
3. **UUID hay ẩn nút UI không thay được kiểm quyền**; test hai user A/B cho mọi endpoint trong CI.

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

## Câu hỏi nối tiếp

- **Phát hiện IDOR có hệ thống?** Test tích hợp với hai user A/B: A gọi tài nguyên của B phải nhận 404; đưa vào CI cho mọi endpoint.
- **Function-level khác object-level ra sao?** Function-level: được gọi endpoint không; object-level: được đụng bản ghi này không.
- **Phát hiện kẻ dò ID?** Log và cảnh báo khi một user nhận nhiều 404/403 liên tiếp trên ID tuần tự.
- **Bẫy:** "Ẩn nút trên UI là đủ." Kẻ tấn công gọi API trực tiếp.
