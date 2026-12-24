---
title: "Dependency Inversion khác Dependency Injection thế nào? Có cần interface cho mọi bean không?"
level: mid
access: pro
order: 250
subtopic: solid
tags: [solid, dip, dependency-injection, spring]
posts: [solid-voi-vi-du-java, kien-truc-layered-hexagonal-clean]
related: [open-closed-principle, hexagonal-ports-and-adapters, solid-principles-overview]
quiz:
  question: "`OrderService` nhận `MySqlOrderDao` (lớp cụ thể) qua constructor. Nhận xét nào đúng?"
  options:
    - "Đúng DIP, vì dependency được tiêm từ bên ngoài"
    - "Vi phạm DI, vì không dùng `@Autowired` trên field"
    - "Đúng DIP, vì Spring container quản lý cả hai bean"
    - "Có DI nhưng không có DIP: nghiệp vụ phụ thuộc lớp hạ tầng cụ thể"
  answer: 3
  why: "DI là kỹ thuật tiêm dependency; DIP đòi nghiệp vụ phụ thuộc abstraction do chính nó sở hữu. Tiêm thẳng `MySqlOrderDao` là DI mà không có DIP."
  wrong:
    - "Tiêm từ ngoài mới là DI. DIP còn đòi kiểu được tiêm là abstraction, mà `MySqlOrderDao` là lớp cụ thể."
    - "Constructor injection chính là DI, và còn là cách được khuyên dùng hơn `@Autowired` trên field."
    - "Container quản lý bean không nói gì về chiều phụ thuộc: `OrderService` vẫn biết tới một lớp MySQL cụ thể."
---

## Trả lời ngắn

**DIP là nguyên tắc**: code **phụ thuộc interface do phía nghiệp vụ sở hữu**. **DI là kỹ thuật**: object **nhận dependency từ ngoài** thay vì tự `new`.

```mermaid
flowchart TD
  S["PlaceOrderService"] -->|"phụ thuộc"| P["OrderRepository interface<br/>thuộc phía nghiệp vụ"]
  J["JpaOrderRepository"] -->|"implement"| P
  C["Spring container"] -->|"inject qua constructor"| S
```

**3 ý phải nói:**

1. DIP là nguyên tắc, DI là kỹ thuật.
2. Tiêm lớp cụ thể là có DI mà không có DIP.
3. Không cần interface cho mọi bean.

## 1. "Đảo" ở chỗ nào?

Giống ổ cắm điện: nhà quy định chuẩn ổ cắm, nhà sản xuất thiết bị làm phích theo chuẩn đó, chứ nhà không đi đổi ổ theo từng thiết bị.

```java
public interface OrderRepository { void save(Order o); }          // ở domain
class PlaceOrderService {
    private final OrderRepository orders;                          // phụ thuộc interface
    PlaceOrderService(OrderRepository orders) { this.orders = orders; }   // DI
}
class JpaOrderRepository implements OrderRepository { ... }       // hạ tầng theo domain
```

Nếu `OrderRepository` nằm cạnh code JPA thì nghiệp vụ vẫn phụ thuộc hạ tầng.

## 2. DIP, DI, IoC container khác nhau thế nào?

| Khái niệm | Là gì | Ví dụ |
|---|---|---|
| DIP | nguyên tắc: ai sở hữu interface | interface ở domain |
| DI | kỹ thuật: nhận dependency từ ngoài | constructor injection |
| IoC container | công cụ tự làm DI | Spring |

Dùng **constructor injection**, field `final`: dependency rõ, test không cần Spring.

## 3. Có cần interface cho mọi bean không?

Không. Spring Boot mặc định dùng **CGLIB proxy** cho class thường, Mockito mock được class.
- **Nên có**: cửa ra hệ thống ngoài (DB, thanh toán, mail), nhiều implementation thật.
- **Không cần**: `OrderService` + `OrderServiceImpl` một-một chỉ thêm file.

## Câu hỏi nối tiếp

- **DIP liên quan gì hexagonal architecture?** Là nền của nó: phụ thuộc luôn hướng vào domain.
- **Vì sao trước kia ai cũng tạo interface?** JDK proxy cần interface; nay CGLIB thay thế được.
- **Bẫy:** "Dùng `@Autowired` là đã áp dụng DIP." Đó chỉ là DI; DIP phụ thuộc vào ai sở hữu interface.
