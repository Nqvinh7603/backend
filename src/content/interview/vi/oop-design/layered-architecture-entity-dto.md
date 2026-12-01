---
title: "Layered architecture là gì? Package theo tầng hay theo tính năng?"
level: junior
access: free
order: 710
subtopic: architecture
tags: [architecture, layered, dto]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [hexagonal-ports-and-adapters, domain-model-vs-jpa-entity, architecture-rules-enforcement]
quiz:
  question: "Controller trả thẳng entity JPA `User` (có `passwordHash`, quan hệ lazy) ra JSON. Hướng sửa page khuyên là gì?"
  options:
    - "Trả DTO response riêng, map tường minh từ entity"
    - "Bật open-in-view để lazy load được lúc serialize"
    - "Cho controller gọi thẳng repository để bớt một tầng"
    - "Đổi mọi quan hệ sang `EAGER` để JSON luôn đủ dữ liệu"
  answer: 0
  why: "Ở ranh giới controller dữ liệu vào ra là DTO, không phải entity JPA, để không lộ field nhạy cảm hay dính lazy loading. Open-in-view chỉ che lỗi và giữ kết nối DB suốt request; page khuyên tắt nó."
---

## Trả lời ngắn

**Layered architecture** chia ứng dụng theo trách nhiệm kỹ thuật: **controller → service → repository**, **mỗi tầng chỉ gọi tầng ngay dưới**. Ở ranh giới controller, dữ liệu vào ra là **DTO**, không phải entity JPA.

```mermaid
flowchart TD
  R["HTTP request"] -->|"Request DTO"| C["Controller"]
  C --> S["Service: nghiệp vụ"]
  S --> P["Repository"]
  P --> DB["Database"]
  C -->|"Response DTO"| O["HTTP response"]
```

**3 ý phải nói:**

1. **Controller → service → repository**; tầng **đóng**, không nhảy cóc (controller không gọi thẳng repository).
2. Ở ranh giới controller dùng **DTO riêng cho request và response**, không trả entity JPA.
3. **Tắt open-in-view**; ưu tiên **package-by-feature** hơn package-by-layer.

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

## Câu hỏi nối tiếp

- **Nhược điểm của layered thuần?** Tầng business phụ thuộc tầng persistence (JPA lọt vào domain); đó là động lực của hexagonal/clean.
- **Sinkhole anti-pattern là gì?** Các tầng chỉ chuyển tiếp mà không làm gì; chấp nhận được ở mức ít.
- **API versioning liên quan gì?** DTO cho phép version API độc lập với schema DB.
- **Bẫy:** "DTO là trùng lặp vô ích." Nó là hợp đồng công khai có vòng đời riêng, khác mô hình lưu trữ.
