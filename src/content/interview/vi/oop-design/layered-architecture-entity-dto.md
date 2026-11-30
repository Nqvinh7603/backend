---
title: "Layered architecture là gì? Package theo tầng hay theo tính năng?"
level: junior
access: free
order: 610
subtopic: architecture
tags: [architecture, layered, dto]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [hexagonal-ports-and-adapters, domain-model-vs-jpa-entity, architecture-rules-enforcement]
---

## Trả lời ngắn

**Layered architecture** chia ứng dụng thành các tầng theo trách nhiệm kỹ thuật, thường là **controller** (presentation), **service** (business), **repository** (persistence); **mỗi tầng chỉ gọi tầng ngay dưới**. "Tầng đóng" nghĩa là request bắt buộc đi qua tầng đó, không nhảy cóc (controller không gọi thẳng repository). Ở ranh giới controller, dữ liệu vào ra là **DTO** chứ không phải entity JPA (lý do chi tiết: xem câu entity vs DTO trong JPA).

## 1. DTO trông thế nào?

```java
public record OrderResponse(String id, String status, BigDecimal total, List<ItemDto> items) {
    static OrderResponse from(Order o) { ... }   // map tường minh, hoặc MapStruct
}
```

Đặt **`spring.jpa.open-in-view=false`** để lỗi lazy lộ ra sớm thay vì thành N+1 trên production.

## 2. Package-by-layer hay package-by-feature?

| Tiêu chí | Package-by-layer | Package-by-feature |
|---|---|---|
| Cấu trúc | `controller/`, `service/`, `repository/` | `order/`, `payment/`, mỗi package đủ ba lớp |
| Một tính năng nằm ở | rải khắp các package | một chỗ |
| Visibility | mọi thứ phải `public` | class package-private được |
| Tách module sau này | khó | là bước đệm tự nhiên |

Có thể kết hợp: **chia theo feature ở trên, theo layer bên trong**.

## Tóm tắt

- Layered: controller → service → repository, không nhảy cóc.
- DTO riêng cho request và response.
- Tắt open-in-view; ưu tiên package-by-feature.

## Câu hỏi nối tiếp

- **Nhược điểm của layered thuần?** Tầng business phụ thuộc tầng persistence (JPA lọt vào domain); đó là động lực của hexagonal/clean.
- **Sinkhole anti-pattern là gì?** Các tầng chỉ chuyển tiếp mà không làm gì; chấp nhận được ở mức ít.
- **API versioning liên quan gì?** DTO cho phép version API độc lập với schema DB.
- **Bẫy:** "DTO là trùng lặp vô ích." Nó là hợp đồng công khai có vòng đời riêng, khác mô hình lưu trữ.
