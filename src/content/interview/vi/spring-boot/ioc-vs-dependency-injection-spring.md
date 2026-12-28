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

IoC là nguyên lý: class không tự tạo dependency mà để framework lo. DI là cách làm: truyền dependency vào. `ApplicationContext` tạo và giữ các bean.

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

## 1. Constructor injection giúp test thay client thật bằng mock

Test tính tổng tiền chỉ cần kiểm phép cộng, nhưng `OrderService` tự `new VnpayClient()` bên trong nên test nào cũng kéo theo client thật.

```java
// Gắn chặt: không thay được bằng mock
class OrderService { private final PaymentClient client = new VnpayClient(); }
// DI: container truyền implementation vào
@Service class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

Bản dưới nhận `PaymentClient` qua constructor. Test viết `new OrderService(mockClient)` là xong, không phải chờ Spring khởi động. Sau này đổi cổng thanh toán, bạn viết thêm một class implement `PaymentClient`, còn `OrderService` giữ nguyên.

## 2. `ApplicationContext` tạo bean và truyền dependency vào

Khi app chạy thật, `ApplicationContext` gọi constructor đó. Lúc khởi động nó thấy `@Service` trên `OrderService`, xem constructor cần gì, tìm bean `PaymentClient` rồi truyền vào. Object do nó tạo và giữ như vậy gọi là bean, mặc định mỗi khai báo một object dùng chung.

Việc tạo object đã chuyển từ `OrderService` sang container, và chữ "đảo ngược" trong IoC nói về chuyện đó. Bạn cũng sẽ gặp tên `BeanFactory`: nó là phần lõi tạo và tra bean. `ApplicationContext` kế thừa nó, tạo sẵn singleton lúc khởi động và thêm event, profile, i18n. Spring Boot dùng `ApplicationContext`.

## Câu hỏi nối tiếp

- **Constructor, setter hay field injection?** Constructor cho dependency bắt buộc; tránh `@Autowired` trên field.
- **IoC có rộng hơn DI không?** Có: event listener, template method cũng là IoC.
- **Bẫy:** Một class inject 12 dependency vẫn chạy với Spring, nhưng test phải dựng 12 mock. Đó là lúc nên tách class.
