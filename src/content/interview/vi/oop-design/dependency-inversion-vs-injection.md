---
title: "Dependency Inversion khác Dependency Injection thế nào? Có cần interface cho mọi bean không?"
level: mid
access: free
order: 140
tags: [solid, dip, dependency-injection, spring]
posts: [solid-voi-vi-du-java, kien-truc-layered-hexagonal-clean]
related: [open-closed-principle, hexagonal-ports-and-adapters, solid-principles-overview]
---

## Trả lời ngắn

Dependency Inversion là nguyên tắc thiết kế: module cấp cao (nghiệp vụ) và cấp thấp (DB, HTTP client) đều phụ thuộc vào abstraction, và abstraction thuộc về phía cấp cao — chiều phụ thuộc bị đảo so với luồng gọi. Dependency Injection là kỹ thuật: object nhận dependency từ bên ngoài (constructor) thay vì tự `new`. DI giúp hiện thực DIP nhưng không đồng nghĩa: tiêm thẳng `MySqlOrderDao` là DI mà không có DIP.

## Giải thích sâu

```java
// domain/application sở hữu interface
public interface OrderRepository { Optional<Order> findById(OrderId id); void save(Order o); }

@Service
class PlaceOrderService {
    private final OrderRepository orders;          // phụ thuộc abstraction
    PlaceOrderService(OrderRepository orders) { this.orders = orders; } // DI
}

// infrastructure implement, phụ thuộc ngược vào domain
@Repository
class JpaOrderRepository implements OrderRepository { ... }
```

Điểm "đảo" là **vị trí của interface**: nếu `OrderRepository` nằm trong package persistence cạnh JPA, nghiệp vụ vẫn phụ thuộc vào tầng hạ tầng. Đặt nó ở domain thì infrastructure mới phụ thuộc vào domain.

### "Code to an interface" trong Spring — có bắt buộc không?
Lý do lịch sử: JDK dynamic proxy cho `@Transactional` cần interface, và mock dễ. Ngày nay Spring Boot mặc định dùng CGLIB proxy subclass, Mockito mock được class thường, nên interface **không còn bắt buộc**.

Nên có interface khi: là port ra hệ thống ngoài (DB, payment, mail), có nhiều implementation thật (strategy), ở ranh giới module/thư viện. Không cần khi: service nội bộ chỉ có một implementation và không có lý do thay thế — `OrderService` + `OrderServiceImpl` một-một chỉ thêm file và nhiễu điều hướng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Phân biệt ba khái niệm: DIP (nguyên tắc), DI (kỹ thuật), IoC container (công cụ như Spring tự làm DI).
- Constructor injection > field injection: dependency rõ ràng, field `final`, test không cần Spring.
- Senior: DIP là nền của hexagonal/clean architecture — "dependency rule" hướng vào trong.
- **Hiểu lầm thường gặp:** "Dùng `@Autowired` là đã áp dụng DIP". Chỉ là DI; DIP phụ thuộc vào ai sở hữu abstraction.
