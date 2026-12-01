---
title: "Vì sao nên dùng constructor injection? Spring xử lý circular dependency thế nào?"
level: mid
access: free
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
---

## Trả lời ngắn

**Constructor injection** cho field `final`, object **hợp lệ ngay khi tạo** và test được bằng `new`. Vòng tròn qua constructor thì Spring **không tạo được bean nào trước**; từ **Boot 2.6** vòng tròn bị **cấm mặc định**, cách đúng là sửa thiết kế.

```mermaid
flowchart TD
  A["OrderService<br/>cần PaymentService"] --> B["PaymentService<br/>cần OrderService"]
  B --> A
  A -->|"lúc khởi động"| E["BeanCurrentlyInCreationException"]
  E -->|"sửa thiết kế"| F["Tách service<br/>hoặc dùng event"]
```

**3 ý phải nói:**

1. Constructor injection: **`final`**, hợp lệ ngay, dependency hiện rõ, **test không cần Spring**.
2. Vòng tròn qua constructor **lỗi ngay khi khởi động**; **Boot 2.6+ cấm vòng tròn mặc định** kể cả field/setter.
3. Sửa bằng **tách service hoặc event**; `@Lazy` chỉ là chữa tạm.

## 1. Ba kiểu injection so với nhau thế nào?

| Kiểu | Ưu | Nhược |
|---|---|---|
| Constructor | `final`, bất biến, đủ dependency, dễ test | Dài khi class ôm quá nhiều việc (tín hiệu tốt) |
| Setter | Dependency tuỳ chọn | Object có thể nửa vời |
| Field `@Autowired` | Ngắn | Không `final`, test phải dùng reflection, giấu dependency |

```java
@Service
class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }  // một constructor: không cần @Autowired
}
```

## 2. Trước đây Spring gỡ vòng tròn thế nào?

Với field/setter, Spring dùng **cache 3 tầng**: tạo A thô, đưa một `ObjectFactory` của A vào cache "early singleton"; B cần A thì lấy tham chiếu sớm này (có thể đã bọc proxy). Với constructor thì không được, vì A **chưa tồn tại** khi đang chờ B.

## 3. Gặp `BeanCurrentlyInCreationException` thì sửa sao?

1. **Tách** phần logic dùng chung ra service thứ ba mà cả A và B cùng phụ thuộc.
2. **Đảo chiều bằng event** (`ApplicationEventPublisher`) nếu B chỉ cần báo cho A.
3. **Tạm thời**: `@Lazy` trên tham số constructor (inject proxy trễ) hoặc `ObjectProvider<A>`.

`spring.main.allow-circular-references=true` chỉ dùng lúc migrate, kèm kế hoạch gỡ.

## Câu hỏi nối tiếp

- **`@Lazy` hoạt động ra sao?** Inject một proxy; bean thật chỉ được tạo ở lần gọi đầu.
- **Viết gọn constructor?** Lombok `@RequiredArgsConstructor`.
- **Phát hiện vòng tròn sớm?** Kiểm tra kiến trúc tự động bằng ArchUnit; vòng tròn thường là dấu hiệu ranh giới module sai.
- **Bẫy:** "Spring tự giải quyết circular dependency nên không sao." Spring Boot hiện đại cố tình chặn nó vì nó che giấu thiết kế xấu.
