---
title: "Dependency Inversion khác Dependency Injection thế nào? Có cần interface cho mọi bean không?"
level: mid
access: free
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
---

## Trả lời ngắn

**DIP là nguyên tắc**: cả nghiệp vụ lẫn hạ tầng **phụ thuộc vào abstraction**, và abstraction **thuộc về phía nghiệp vụ**. **DI là kỹ thuật**: object **nhận dependency từ bên ngoài** (constructor) thay vì tự `new`.

```mermaid
flowchart TD
  S["PlaceOrderService"] -->|"phụ thuộc"| P["OrderRepository interface<br/>thuộc phía nghiệp vụ"]
  J["JpaOrderRepository"] -->|"implement"| P
  C["Spring container"] -->|"inject qua constructor"| S
```

**3 ý phải nói:**

1. **DIP = nguyên tắc**, **DI = kỹ thuật**, **IoC container = công cụ**; DI giúp hiện thực DIP nhưng không đồng nghĩa.
2. "Đảo" ở chỗ **interface thuộc về phía nghiệp vụ**; tiêm thẳng `MySqlOrderDao` là **DI mà không có DIP**.
3. **Constructor injection**, field `final`; interface cho **port** và chỗ có nhiều implementation, không cần cho mọi bean.

## 1. DIP trông thế nào trong code?

```java
// domain/application sở hữu interface
public interface OrderRepository { Optional<Order> findById(OrderId id); void save(Order o); }

@Service
class PlaceOrderService {
    private final OrderRepository orders;                                  // phụ thuộc abstraction
    PlaceOrderService(OrderRepository orders) { this.orders = orders; }   // DI
}

// infrastructure implement, phụ thuộc ngược vào domain
@Repository
class JpaOrderRepository implements OrderRepository { ... }
```

## 2. Điểm "đảo" nằm ở đâu?

Ở **vị trí của interface**:
- `OrderRepository` nằm trong package persistence cạnh JPA: nghiệp vụ **vẫn phụ thuộc** tầng hạ tầng.
- Đặt ở domain: **infrastructure mới phụ thuộc vào domain**.

## 3. DIP, DI, IoC container khác nhau thế nào?

| Khái niệm | Là gì | Ví dụ |
|---|---|---|
| DIP | nguyên tắc: ai sở hữu abstraction | interface ở domain |
| DI | kỹ thuật: nhận dependency từ ngoài | constructor injection |
| IoC container | công cụ tự làm DI | Spring |

**Constructor injection** hơn field injection: dependency rõ ràng, field `final`, test không cần Spring.

## 4. Có cần interface cho mọi bean không?

Không. Lý do lịch sử: JDK dynamic proxy cho `@Transactional` cần interface, và mock dễ. Nay Spring Boot mặc định **CGLIB proxy**, Mockito mock được class thường.

- **Nên có interface**: port ra hệ thống ngoài (DB, payment, mail), nhiều implementation thật (strategy), ranh giới module/thư viện.
- **Không cần**: service nội bộ một implementation, không lý do thay thế; `OrderService` + `OrderServiceImpl` một-một chỉ thêm file và nhiễu điều hướng.

## Câu hỏi nối tiếp

- **DIP liên quan gì tới hexagonal/clean architecture?** Là nền của chúng: "dependency rule" hướng vào trong.
- **Vì sao Spring từng khuyên "code to an interface"?** JDK proxy cần interface; nay CGLIB thay thế được.
- **Bẫy:** "Dùng `@Autowired` là đã áp dụng DIP." Chỉ là DI; DIP phụ thuộc vào ai sở hữu abstraction.
