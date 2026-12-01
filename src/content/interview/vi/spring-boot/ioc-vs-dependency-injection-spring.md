---
title: "IoC và Dependency Injection khác nhau thế nào? Bean và ApplicationContext là gì?"
level: junior
access: free
order: 110
subtopic: ioc-beans
tags: [ioc, di, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "`OrderService` nhận `PaymentClient` qua constructor thay vì tự `new VnpayClient()`. Lợi ích thực tế lớn nhất là gì?"
  options:
    - "Ứng dụng chạy nhanh hơn vì Spring cache sẵn object"
    - "Bắt buộc phải có Spring container mới chạy được unit test"
    - "Mỗi lần gọi method sẽ nhận một `PaymentClient` mới"
    - "Unit test chỉ cần `new OrderService(mockClient)`, không cần container"
  answer: 3
  why: "DI đẩy việc chọn implementation ra ngoài class, nên test truyền mock thẳng qua constructor. Hiệu năng không phải lý do, và bean mặc định là singleton chứ không tạo mới mỗi lần gọi."
---

## Trả lời ngắn

**IoC** là nguyên lý: code không tự tạo dependency mà giao cho framework. **DI** là cách làm IoC: dependency được truyền vào; **`ApplicationContext`** là container tạo và quản lý các **bean**.

```mermaid
flowchart TD
  C["ApplicationContext"] -->|"tạo"| R["OrderRepository bean"]
  C -->|"tạo"| S["OrderService bean"]
  R -->|"inject qua constructor"| S
  T["Unit test"] -->|"new với mock"| S
```

**3 ý phải nói:**

1. **IoC** là nguyên lý, **DI** là kỹ thuật: truyền dependency qua constructor, setter hoặc field.
2. **Bean** là object Spring quản lý; **`ApplicationContext`** là container, tạo sẵn singleton, có event, profile, i18n.
3. Lợi ích thật của DI: **test không cần container** và domain giữ được độc lập với framework.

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

## Câu hỏi nối tiếp

- **Bean được tạo lúc nào?** Singleton tạo lúc khởi động (eager); `@Lazy` để trì hoãn.
- **Service Locator có gì dở?** Dependency bị giấu, phải đọc code mới biết class cần gì, test khó hơn.
- **DI giúp kiến trúc thế nào?** Domain không biết Spring hay DB cụ thể, chỉ biết interface.
- **Constructor, setter hay field injection?** Constructor cho dependency bắt buộc (field `final`, test bằng `new`); setter cho dependency tuỳ chọn; tránh field injection (`@Autowired` trên field) vì không `final` được và test phải dùng reflection.
- **Bẫy:** "Dùng Spring là có DI tốt." Inject 12 dependency vào một class vẫn là thiết kế tồi; DI chỉ làm vấn đề lộ rõ hơn.
