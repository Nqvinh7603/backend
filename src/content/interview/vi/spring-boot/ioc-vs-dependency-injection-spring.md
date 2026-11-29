---
title: "IoC và Dependency Injection khác nhau thế nào? Bean và ApplicationContext là gì?"
level: junior
access: free
order: 110
subtopic: ioc-beans
tags: [ioc, di, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency, spring-bean-lifecycle-beanpostprocessor]
---

## Trả lời ngắn

**IoC** (Inversion of Control, đảo ngược quyền điều khiển) là nguyên lý: code của bạn không tự tạo dependency nữa mà giao cho framework. **DI** (Dependency Injection) là một cách làm IoC: dependency được truyền vào qua constructor, setter hoặc field. **Bean** là object do Spring tạo và quản lý; **`ApplicationContext`** là container đó.

## 1. Không có DI thì sao?

Class tự `new` dependency nên bị gắn chặt vào implementation:

```java
// Gắn chặt: không thay được bằng mock hay implementation khác
class OrderService { private final PaymentClient client = new VnpayClient(); }

// DI: container quyết định truyền implementation nào vào
@Service
class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

## 2. IoC và DI có phải một không?

**IoC rộng hơn.** Template method, event listener, servlet container gọi code của bạn cũng là IoC. DI chỉ là phần "ai cung cấp dependency". Service Locator là một cách khác đạt IoC, nhưng giấu dependency bên trong class.

## 3. BeanFactory khác ApplicationContext thế nào?

| Tiêu chí | BeanFactory | ApplicationContext |
|---|---|---|
| Vai trò | Interface gốc: tạo và tra cứu bean | Mở rộng BeanFactory |
| Singleton | Tạo khi cần (lazy) | Tạo sẵn lúc khởi động, lỗi cấu hình lộ sớm |
| Thêm | | Event, i18n, `Environment`/profile, tự đăng ký `BeanPostProcessor` |

Spring Boot gần như luôn dùng `ApplicationContext`. Muốn trì hoãn một singleton thì dùng `@Lazy`.

## 4. Lợi ích thật của DI?

- **Test**: `new OrderService(mockClient)`, không cần khởi động Spring.
- **Kiến trúc**: domain phụ thuộc interface (port), adapter hạ tầng thay được mà không sửa nghiệp vụ (kiến trúc hexagonal).

## Tóm tắt

- IoC là nguyên lý, DI là kỹ thuật.
- Bean là object Spring quản lý; ApplicationContext là container.
- ApplicationContext tạo sẵn singleton, có event, profile, i18n.
- DI giúp test không cần container và giữ domain độc lập.

## Câu hỏi nối tiếp

- **Bean được tạo lúc nào?** Singleton tạo lúc khởi động (eager); `@Lazy` để trì hoãn.
- **Service Locator có gì dở?** Dependency bị giấu, phải đọc code mới biết class cần gì, test khó hơn.
- **DI giúp kiến trúc thế nào?** Domain không biết Spring hay DB cụ thể, chỉ biết interface.
- **Constructor, setter hay field injection?** Constructor cho dependency bắt buộc (field `final`, test bằng `new`); setter cho dependency tuỳ chọn; tránh field injection (`@Autowired` trên field) vì không `final` được và test phải dùng reflection.
- **Bẫy:** "Dùng Spring là có DI tốt." Inject 12 dependency vào một class vẫn là thiết kế tồi; DI chỉ làm vấn đề lộ rõ hơn.
