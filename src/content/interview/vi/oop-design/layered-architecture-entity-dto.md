---
title: "Layered architecture là gì? Package theo tầng hay theo tính năng?"
level: junior
access: pro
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
  wrong:
    - "Open-in-view chỉ che lỗi lazy và giữ kết nối DB suốt request; `passwordHash` vẫn lộ ra JSON."
    - "Bớt tầng không đổi thứ được trả ra: JSON vẫn là entity với `passwordHash` và quan hệ lazy."
    - "`EAGER` kéo dữ liệu thừa ở mọi truy vấn và dễ gây N+1, còn `passwordHash` vẫn lộ."
---

## Trả lời ngắn

**Layered architecture** chia app theo tầng: **controller → service → repository**, mỗi tầng chỉ gọi tầng ngay dưới. Ở controller, dữ liệu vào ra là **DTO**, không phải entity JPA.

```mermaid
flowchart TD
  R["HTTP request"] -->|"Request DTO"| C["Controller"]
  C --> S["Service: nghiệp vụ"]
  S --> P["Repository"]
  P --> DB["Database"]
  C -->|"Response DTO"| O["HTTP response"]
```

**3 ý phải nói:**

1. Controller không gọi thẳng repository.
2. API trả DTO, không trả entity.
3. Ưu tiên chia package theo tính năng.

## 1. Vì sao không trả thẳng entity?

Giống đưa khách xem nhà mà mở luôn két sắt: khách chỉ cần phòng khách.
- Lộ field nhạy cảm (`passwordHash`).
- Quan hệ lazy kích hoạt query ẩn lúc chuyển sang JSON, hoặc lỗi `LazyInitializationException`.
- Đổi bảng DB là vỡ API.

```java
public record UserResponse(String id, String name) {
    static UserResponse from(User u) { return new UserResponse(u.id(), u.name()); }
}
```

Đặt **`spring.jpa.open-in-view=false`** để lỗi lazy lộ sớm, không âm thầm chạy thêm query.

## 2. Chia package theo tầng hay theo tính năng?

| Tiêu chí | Theo tầng | Theo tính năng |
|---|---|---|
| Cấu trúc | `controller/`, `service/`, `repository/` | `order/`, `payment/`, mỗi cái đủ ba lớp |
| Một tính năng nằm ở | rải khắp nơi | một chỗ |
| Giấu bên trong | phải để `public` hết | dùng được package-private |
| Tách module sau này | khó | dễ |

Có thể kết hợp: theo tính năng ở ngoài, theo tầng bên trong.

## Câu hỏi nối tiếp

- **Nhược điểm của layered thuần?** Nghiệp vụ phụ thuộc tầng lưu trữ; đó là lý do có hexagonal.
- **Tầng chỉ chuyển tiếp có sao không?** Ít thì chấp nhận được; nhiều thì gộp bớt.
- **Bẫy:** "DTO là trùng lặp vô ích." DTO là hợp đồng API, có vòng đời riêng, khác bảng DB.
