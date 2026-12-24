---
title: "Có hai bean cùng implement một interface thì inject thế nào?"
level: mid
access: pro
order: 150
subtopic: ioc-beans
tags: [di, qualifier, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency]
quiz:
  question: "`SmsSender` có `@Primary` và `EmailSender`, cả hai implement `Sender`. Một constructor nhận `Sender` có `@Qualifier` trỏ tới `emailSender`. Bean nào được inject?"
  options:
    - "`SmsSender`, vì `@Primary` luôn được ưu tiên"
    - "Lỗi `NoUniqueBeanDefinitionException` vì hai chỉ dẫn mâu thuẫn"
    - "`EmailSender`, vì `@Qualifier` thắng `@Primary`"
    - "Bean nào được đăng ký trước thì được chọn"
  answer: 2
  why: "`@Primary` chỉ là mặc định khi caller không chỉ rõ; `@Qualifier` là caller chọn cụ thể nên thắng. Không có mâu thuẫn nào nên cũng không lỗi."
  wrong:
    - "`@Primary` chỉ là mặc định khi chỗ inject không nói gì. Ở đây `@Qualifier` đã chỉ đích danh."
    - "Lỗi đó chỉ xảy ra khi còn nhiều ứng viên ngang nhau. `@Qualifier` đã thu về đúng một bean."
    - "Spring không chọn theo thứ tự đăng ký. Nhiều ứng viên mà không có chỉ dẫn thì nó báo lỗi chứ không đoán."
---

## Trả lời ngắn

Spring tìm bean **theo kiểu**; nhiều ứng viên mà không chỉ rõ thì khởi động lỗi **`NoUniqueBeanDefinitionException`**. Chỉ rõ bằng **`@Primary`**, **`@Qualifier`**, hoặc inject cả **`List<T>`**.

```mermaid
flowchart TD
  I["Inject PaymentGateway"] --> Q["Có @Qualifier?"]
  Q -->|"có"| A["Bean theo qualifier"]
  Q -->|"không"| P["Có @Primary?"]
  P -->|"có"| B["Bean @Primary"]
  P -->|"không"| N["Tên tham số = tên bean?"]
  N -->|"không"| E["NoUniqueBeanDefinitionException"]
```




**3 ý phải nói:**

1. Nhiều bean cùng kiểu thì phải chỉ rõ.
2. `@Qualifier` thắng `@Primary`.
3. Cần tất cả thì inject `List` hoặc `Map`.

## 1. Khi nào `@Primary`, khi nào `@Qualifier`?

Giống quán có món mặc định: khách không chọn thì phục vụ món mặc định (`@Primary`), khách gọi đích danh thì phục vụ đúng món đó (`@Qualifier`).

| Cách | Dùng khi |
|---|---|
| `@Primary` | Có một implementation mặc định rõ ràng |
| `@Qualifier` | Caller chủ động chọn |
| `List`/`Map` | Cần tất cả, chọn lúc chạy |

## 2. Spring chọn theo thứ tự nào?

1. `@Qualifier` khớp.
2. Bean `@Primary`.
3. Tên bean trùng tên tham số (dự phòng cuối).

Vẫn không chọn được thì báo lỗi.

## 3. Strategy pattern với List?

```java
@Service class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {
        byCode = gateways.stream().collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
}
```

Thêm cổng thanh toán mới chỉ cần thêm một bean, không sửa `switch`.

## Câu hỏi nối tiếp

- **Dependency tuỳ chọn?** `ObjectProvider<T>`, không lỗi khi bean không tồn tại.
- **Thay bean trong test?** `@MockitoBean` (thay `@MockBean` đã bị gỡ ở Boot 4).
- **Bẫy:** "Đặt tên field khác là đủ." Đó chỉ là dự phòng cuối, dễ vỡ khi đổi tên.
