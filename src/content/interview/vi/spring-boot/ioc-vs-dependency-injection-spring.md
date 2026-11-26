---
title: "IoC và Dependency Injection khác nhau thế nào? Bean và ApplicationContext là gì?"
level: junior
access: free
order: 10
tags: [ioc, di, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency, spring-bean-lifecycle-beanpostprocessor]
---

## Trả lời ngắn

IoC (Inversion of Control) là nguyên lý: code của bạn không tự tạo và điều phối dependency nữa mà giao quyền đó cho framework. DI là một cách hiện thực IoC: dependency được "tiêm" vào qua constructor, setter hoặc field. Bean là object do Spring container tạo và quản lý vòng đời; `ApplicationContext` chính là container đó, kèm thêm event, i18n, environment, resource loading.

## Giải thích sâu

Không có IoC, class tự `new` dependency nên bị gắn chặt vào implementation cụ thể:

```java
// Gắn chặt: không thay được bằng mock hay implementation khác
class OrderService { private final PaymentClient client = new VnpayClient(); }

// DI: container quyết định implementation nào được truyền vào
@Service
class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

IoC rộng hơn DI: template method, event listener, servlet container gọi code của bạn cũng là IoC. DI chỉ là phần "ai cung cấp dependency".

`BeanFactory` là interface gốc, chỉ lo tạo và tra cứu bean (lazy). `ApplicationContext` mở rộng nó: tạo sẵn singleton lúc khởi động (lỗi cấu hình lộ ra sớm), publish event, đọc `Environment`/profile, tự đăng ký `BeanPostProcessor`. Trong Spring Boot gần như luôn dùng `ApplicationContext`.

Lợi ích thật sự của DI nằm ở test và kiến trúc: unit test chỉ cần `new OrderService(mockClient)` mà không cần khởi động Spring; domain phụ thuộc vào interface (port), còn adapter hạ tầng có thể thay mà không sửa nghiệp vụ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói được IoC là nguyên lý, DI là kỹ thuật; Service Locator là một cách khác để đạt IoC nhưng giấu dependency.
- Nối tiếp hay gặp: `BeanFactory` khác `ApplicationContext` thế nào, bean được tạo lúc nào (eager singleton mặc định, `@Lazy` để trì hoãn).
- Ý ghi điểm Senior: DI cho phép test không cần container và giữ domain độc lập với framework (hexagonal).
- **Hiểu lầm thường gặp:** "dùng Spring là có DI tốt". Inject 12 dependency vào một class vẫn là thiết kế tồi; DI chỉ làm lộ vấn đề rõ hơn.
