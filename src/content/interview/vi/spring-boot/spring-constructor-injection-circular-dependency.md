---
title: "Vì sao nên dùng constructor injection? Spring xử lý circular dependency thế nào?"
level: mid
access: pro
order: 140
subtopic: ioc-beans
tags: [di, constructor-injection, circular-dependency]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-multiple-beans-qualifier-primary, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "`A` nhận `B` qua constructor và `B` nhận `A` qua constructor, chạy Spring Boot 3. Chuyện gì xảy ra?"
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

**Constructor injection** cho field `final`, object **hợp lệ ngay khi tạo**. Vòng tròn qua constructor thì Spring **không tạo được bean nào trước**, lỗi khi khởi động; cách đúng là **sửa thiết kế**.

```mermaid
flowchart TD
  A["OrderService<br/>cần PaymentService"] --> B["PaymentService<br/>cần OrderService"]
  B --> A
  A -->|"lúc khởi động"| E["BeanCurrentlyInCreationException"]
  E -->|"sửa thiết kế"| F["Tách service<br/>hoặc dùng event"]
```




**3 ý phải nói:**

1. Constructor: `final`, dễ test.
2. Vòng tròn qua constructor lỗi ngay.
3. Sửa bằng tách service hoặc event.

## 1. Ba kiểu injection so với nhau thế nào?

Giống mua đồ chơi: hộp có đủ linh kiện ngay từ đầu (constructor) thì yên tâm, còn hộp bổ sung linh kiện dần (setter, field) dễ thiếu.

| Kiểu | Ưu | Nhược |
|---|---|---|
| Constructor | `final`, đủ dependency, dễ test | Dài khi class ôm quá nhiều việc |
| Setter | Dependency tuỳ chọn | Object có thể thiếu |
| Field `@Autowired` | Ngắn | Không `final`, khó test |

## 2. Vì sao vòng tròn qua constructor lỗi?

A cần B tạo xong, B cần A tạo xong: **không ai tạo được trước**, khởi động lỗi `BeanCurrentlyInCreationException`. Từ **Spring Boot 2.6**, vòng tròn bị **cấm mặc định** kể cả qua field/setter.

## 3. Sửa thế nào?

1. **Tách** phần dùng chung ra service thứ ba.
2. **Dùng event** nếu B chỉ cần báo cho A.
3. **Tạm thời**: `@Lazy` trên tham số constructor hoặc `ObjectProvider<A>`.

## Câu hỏi nối tiếp

- **`@Lazy` hoạt động ra sao?** Inject một proxy; bean thật tạo ở lần gọi đầu.
- **Phát hiện vòng tròn sớm?** ArchUnit kiểm phụ thuộc giữa các module.
- **Bẫy:** "Spring tự gỡ vòng tròn nên không sao." Boot hiện đại cố tình chặn vì nó che thiết kế xấu.
