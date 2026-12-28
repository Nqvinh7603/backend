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
  question: "Controller trả thẳng entity JPA `User` (có `passwordHash`, quan hệ lazy) ra JSON. Nên sửa thế nào?"
  options:
    - "Trả DTO response riêng, map tường minh từ entity"
    - "Bật open-in-view để lazy load được lúc serialize"
    - "Cho controller gọi thẳng repository để bớt một tầng"
    - "Đổi mọi quan hệ sang `EAGER` để JSON luôn đủ dữ liệu"
  answer: 0
  why: "Ở ranh giới controller dữ liệu vào ra là DTO, không phải entity JPA, để không lộ field nhạy cảm hay gặp lỗi lazy loading. Open-in-view chỉ che lỗi và giữ kết nối DB suốt request, nên tắt đi."
  wrong:
    - "Open-in-view chỉ che lỗi lazy và giữ kết nối DB suốt request; `passwordHash` vẫn lộ ra JSON."
    - "Bớt tầng không đổi thứ được trả ra: JSON vẫn là entity với `passwordHash` và quan hệ lazy."
    - "`EAGER` kéo dữ liệu thừa ở mọi truy vấn và dễ gây N+1, còn `passwordHash` vẫn lộ."
---

## Trả lời ngắn

Controller nhận request, service xử lý nghiệp vụ, repository đọc ghi DB; mỗi tầng chỉ gọi tầng ngay dưới. Dữ liệu vào ra ở controller là DTO, đừng dùng entity JPA.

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

## 1. Trả DTO thay vì entity JPA từ controller

`GET /users/42` trả thẳng entity `User`, thế là mật khẩu đã băm ra tới trình duyệt. Quan hệ lazy còn gây thêm vấn đề: lúc chuyển sang JSON, chạm tới quan hệ nào là chạy thêm query cho quan hệ đó, hoặc ném `LazyInitializationException` nếu session đã đóng. Về sau bạn đổi cột trong DB, sửa entity theo, và client hỏng.

Trả một DTO chỉ gồm những gì client cần:

```java
public record UserResponse(String id, String name) {
    static UserResponse from(User u) { return new UserResponse(u.id(), u.name()); }
}
```

Đặt thêm `spring.jpa.open-in-view=false`. Spring Boot mặc định bật nó, session mở tới hết request nên lỗi lazy bị che đi, còn kết nối DB thì bị giữ lâu.

## 2. Chia package theo tính năng thay vì theo tầng

Chia theo tầng thành `controller/`, `service/`, `repository/` thì code của một tính năng nằm rải ở cả ba nơi. Class phải để `public` thì package bên kia mới gọi được, nên chẳng giấu được gì.

Nên chia theo tính năng: `order/` chứa đủ ba lớp của đơn hàng, `payment/` cũng vậy. Class nội bộ để package-private, sau này muốn tách `payment/` thành module riêng cũng dễ. Bên trong mỗi package vẫn đi theo thứ tự controller, service, repository. App chỉ có vài entity thì chia theo tầng vẫn đủ dùng.

## Câu hỏi nối tiếp

- **Nhược điểm của layered thuần?** Nghiệp vụ phụ thuộc tầng lưu trữ; đó là lý do có hexagonal.
- **Tầng chỉ chuyển tiếp có sao không?** Ít thì chấp nhận được; nhiều thì gộp bớt.
- **Bẫy:** Thấy DTO trùng field với entity rồi bỏ đi cho gọn thì API dính luôn vào bảng DB. DTO là hợp đồng với client, thay đổi theo nhịp riêng.
