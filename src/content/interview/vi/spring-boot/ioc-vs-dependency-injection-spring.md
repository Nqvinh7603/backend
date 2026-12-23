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
  wrong:
    - "Nhận object qua constructor không làm code chạy nhanh hơn."
    - "Ngược lại: test tự truyền mock vào constructor nên không cần container."
    - "`PaymentClient` được truyền một lần lúc tạo `OrderService`; mọi lần gọi sau dùng lại object đó."
---

## Trả lời ngắn

**IoC** là nguyên lý: code **không tự tạo dependency** mà giao cho framework. **DI** là cách làm IoC: dependency được **truyền vào**. **`ApplicationContext`** là container tạo và quản lý các **bean**.

```mermaid
flowchart TD
  C["ApplicationContext"] -->|"tạo"| R["OrderRepository bean"]
  C -->|"tạo"| S["OrderService bean"]
  R -->|"inject qua constructor"| S
  T["Unit test"] -->|"new với mock"| S
```




**3 ý phải nói:**

1. IoC là nguyên lý, DI là kỹ thuật.
2. Bean là object Spring quản lý.
3. Lợi ích thật: test không cần container.

## 1. Không có DI thì sao?

Giống quán ăn tự trồng rau, tự nuôi gà: muốn đổi nhà cung cấp là phải đập đi làm lại. DI là để người khác giao rau tới cửa.

```java
// Gắn chặt: không thay được bằng mock
class OrderService { private final PaymentClient client = new VnpayClient(); }
// DI: container truyền implementation vào
@Service class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

## 2. Lợi ích thật của DI là gì?

- **Test**: `new OrderService(mockClient)`, không cần khởi động Spring.
- **Kiến trúc**: nghiệp vụ chỉ phụ thuộc interface, đổi hạ tầng không phải sửa nghiệp vụ.

## 3. BeanFactory khác ApplicationContext thế nào?

| | BeanFactory | ApplicationContext |
|---|---|---|
| Vai trò | Gốc: tạo và tra bean | Mở rộng BeanFactory |
| Singleton | Tạo khi cần | Tạo sẵn lúc khởi động |
| Thêm | | Event, profile, i18n |

Spring Boot gần như luôn dùng `ApplicationContext`.

## Câu hỏi nối tiếp

- **Constructor, setter hay field injection?** Constructor cho dependency bắt buộc; tránh `@Autowired` trên field.
- **IoC có rộng hơn DI không?** Có: event listener, template method cũng là IoC.
- **Bẫy:** "Dùng Spring là có DI tốt." Inject 12 dependency vào một class vẫn là thiết kế tồi.
