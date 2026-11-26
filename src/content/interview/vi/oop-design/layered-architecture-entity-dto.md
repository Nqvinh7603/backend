---
title: "Layered architecture là gì? Vì sao không nên trả entity JPA thẳng ra API?"
level: junior
access: free
order: 280
tags: [architecture, layered, dto]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [hexagonal-ports-and-adapters, domain-model-vs-jpa-entity, architecture-rules-enforcement]
---

## Trả lời ngắn

Layered architecture chia ứng dụng thành các tầng theo trách nhiệm kỹ thuật — thường là controller (presentation), service (business), repository (persistence) — mỗi tầng chỉ gọi tầng ngay dưới. "Tầng đóng" nghĩa là request bắt buộc đi qua tầng đó, không được nhảy cóc (controller không gọi thẳng repository). Không trả entity JPA ra API vì nó gắn hợp đồng API vào schema DB, dễ lộ dữ liệu nhạy cảm, và gây lỗi lazy loading/vòng lặp JSON.

## Giải thích sâu

### Vấn đề khi trả entity
- **Coupling**: đổi tên cột hoặc tách bảng là phá client.
- **Lộ dữ liệu**: `passwordHash`, `internalNote` ra JSON; ngược lại nhận entity từ request cho phép mass assignment (client gửi `"role":"ADMIN"`).
- **Lazy loading**: serialize gọi getter quan hệ `LAZY` → `LazyInitializationException`, hoặc với Open Session in View là N+1 query ẩn.
- **Vòng lặp**: quan hệ hai chiều `Order` ↔ `OrderItem` làm Jackson đệ quy vô hạn.

```java
public record OrderResponse(String id, String status, BigDecimal total, List<ItemDto> items) {
    static OrderResponse from(Order o) { ... }   // map tường minh, hoặc MapStruct
}
```
Tắt `spring.jpa.open-in-view=false` để lỗi lazy lộ ra sớm thay vì thành N+1 trên production.

### Package-by-layer vs package-by-feature
Package-by-layer (`controller/`, `service/`, `repository/`) dễ hiểu nhưng một tính năng rải khắp các package, và mọi thứ phải `public`. Package-by-feature (`order/`, `payment/`, mỗi package có controller, service, repository riêng) giữ code thay đổi cùng nhau ở cùng chỗ, cho phép class package-private, và là bước đệm để tách module/service sau này. Có thể kết hợp: chia theo feature ở trên, theo layer bên trong.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhược của layered thuần: tầng business phụ thuộc vào tầng persistence (JPA lọt vào domain) — động lực của hexagonal/clean.
- "Sinkhole anti-pattern": các tầng chỉ chuyển tiếp không làm gì; chấp nhận được ở mức ít.
- Senior: chọn DTO khác nhau cho request và response, versioning API độc lập với schema.
- **Hiểu lầm thường gặp:** "DTO là trùng lặp vô ích". Nó là hợp đồng công khai có vòng đời riêng, khác với mô hình lưu trữ.
