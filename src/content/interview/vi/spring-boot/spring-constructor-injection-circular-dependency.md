---
title: "Vì sao nên dùng constructor injection? Spring xử lý circular dependency thế nào?"
level: mid
access: pro
order: 160
subtopic: ioc-beans
tags: [di, constructor-injection, circular-dependency]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-multiple-beans-qualifier-primary, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "`A` nhận `B` qua constructor và `B` nhận `A` qua constructor, chạy Spring Boot 4. Chuyện gì xảy ra?"
  options:
    - "Khởi động lỗi: không bean nào tạo được trước, vòng tròn bị báo ngay"
    - "Spring tự tạo proxy sớm để gỡ vòng tròn, app chạy bình thường"
    - "App chạy được nhưng một trong hai field là `null`"
    - "Chỉ lỗi khi lần đầu gọi method của `A`"
  answer: 0
  why: "Qua constructor, mỗi bean cần bean kia tạo xong trước nên lỗi ngay lúc khởi động. Early reference chỉ gỡ được vòng tròn field/setter, và từ Boot 2.6 cách đó cũng bị cấm mặc định."
  wrong:
    - "Early reference cần object đã được `new` xong, nên chỉ gỡ được vòng tròn qua field/setter. Ở đây chưa bean nào tạo được."
    - "Constructor injection không để lại field `null`: thiếu dependency là Spring dừng luôn, không tạo bean dở dang."
    - "Bean singleton được tạo ngay lúc khởi động, nên vòng tròn lộ ra ở đó, không đợi tới lời gọi đầu tiên."
---

## Trả lời ngắn

Constructor injection cho field `final`, object đủ dependency ngay khi tạo. Hai bean cần nhau qua constructor thì không bean nào tạo được trước, app lỗi lúc khởi động. Nên sửa thiết kế.

```mermaid
flowchart TD
  A["OrderService<br/>cần PaymentService"] --> B["PaymentService<br/>cần OrderService"]
  B --> A
  A -->|"lúc khởi động"| E["BeanCurrentlyInCreationException"]
  E -->|"sửa thiết kế"| F["Tách service<br/>hoặc dùng event"]
```

**3 ý phải nói:**

1. Constructor: field `final`, dễ test.
2. Vòng tròn qua constructor lỗi ngay khi khởi động.
3. Sửa bằng tách service hoặc event.

## 1. Constructor bắt buộc truyền đủ dependency

Viết unit test cho `OrderService` dùng field `@Autowired`: `new OrderService()` biên dịch được, nhưng gọi `create()` thì `NullPointerException` vì `paymentService` chưa có. Với constructor, trình biên dịch bắt bạn truyền `paymentService` vào. Field cũng để `final` được.

Nên mặc định dùng constructor. Setter chỉ hợp với dependency tuỳ chọn. Constructor dài bảy tám tham số thường là dấu hiệu class làm quá nhiều việc.

## 2. Vòng phụ thuộc qua constructor gây `BeanCurrentlyInCreationException`

Muốn `new OrderService(...)` phải có `PaymentService`, mà muốn có `PaymentService` lại cần `OrderService`. Spring phát hiện lúc khởi động và in ra các bean trong vòng.

Với field hoặc setter, Spring có thể `new` object trước rồi gán dependency sau, nên về kỹ thuật là gỡ được. Từ Spring Boot 2.6, cách này cũng bị cấm mặc định. Bật lại bằng `spring.main.allow-circular-references=true` không cứu được vòng qua constructor.

## 3. Tách service hoặc dùng event để bỏ vòng phụ thuộc

Nếu hai bên cần chung một đoạn logic, chuyển nó sang service thứ ba cho cả hai gọi. Nếu `PaymentService` chỉ cần báo đã thu tiền, cho nó phát event và `OrderService` lắng nghe.

Chưa sửa ngay được thì đặt `@Lazy` lên một tham số constructor, hoặc nhận `ObjectProvider<OrderService>`. App chạy được nhưng vòng phụ thuộc vẫn còn.

## Câu hỏi nối tiếp

- **`@Lazy` hoạt động ra sao?** Spring inject một proxy, khi gọi method mới lấy bean thật từ container.
- **Phát hiện vòng tròn sớm bằng gì?** ArchUnit có luật cấm phụ thuộc vòng giữa các package.
- **Bẫy:** Đổi constructor sang field `@Autowired` để hết lỗi thì trên Boot 2.6 trở lên vẫn lỗi, lại mất field `final`.
