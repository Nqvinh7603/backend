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

Theo DIP, nghiệp vụ phụ thuộc interface do chính nó sở hữu, hạ tầng implement interface đó. Với DI, object nhận dependency từ ngoài, không tự `new`.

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

## 1. DIP đặt interface `OrderRepository` ở phía nghiệp vụ

Xem phần `import` của `PlaceOrderService`: nếu có class từ package JPA thì nghiệp vụ đang phụ thuộc hạ tầng. DIP đổi chiều đó bằng một interface nằm trong domain:

```java
public interface OrderRepository { void save(Order o); }          // ở domain
class PlaceOrderService {
    private final OrderRepository orders;                          // phụ thuộc interface
    PlaceOrderService(OrderRepository orders) { this.orders = orders; }   // DI
}
class JpaOrderRepository implements OrderRepository { ... }       // hạ tầng theo domain
```

Giờ `JpaOrderRepository` phải theo interface của domain. Vị trí của interface là điểm quyết định: đặt nó cạnh code JPA thì nghiệp vụ vẫn import từ hạ tầng như cũ.

## 2. Constructor injection là DI, chưa chắc có DIP

`OrderService` nhận `MySqlOrderDao` qua constructor thì đã có DI, vì nó không tự `new`. DIP thì chưa, vì nó vẫn biết đích danh một class MySQL.

Spring là IoC container, tức công cụ tạo object và tiêm giúp bạn. Không có Spring thì gọi `new PlaceOrderService(repo)` cũng là DI. Nên dùng constructor injection với field `final`: nhìn constructor là biết class cần gì, và test không phải khởi động Spring.

## 3. Bean gọi ra hệ ngoài mới cần interface riêng

Cặp `OrderService` và `OrderServiceImpl` một-một chỉ thêm file. Spring Boot mặc định tạo CGLIB proxy cho class thường, Mockito cũng mock được class, nên hai lý do kỹ thuật ngày trước không còn.

Interface có ích khi code gọi ra DB, cổng thanh toán, mail, hoặc khi có nhiều implementation thật.

## Câu hỏi nối tiếp

- **DIP liên quan gì hexagonal architecture?** Là nền của nó: phụ thuộc luôn hướng vào domain.
- **Vì sao trước kia ai cũng tạo interface?** JDK proxy cần interface; nay CGLIB thay thế được.
- **Bẫy:** Thấy `@Autowired` rồi kết luận code đã theo DIP. Annotation đó chỉ làm DI, còn DIP phải xem interface thuộc về ai.
