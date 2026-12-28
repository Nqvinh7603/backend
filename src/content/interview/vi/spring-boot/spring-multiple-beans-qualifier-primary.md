---
title: "Có hai bean cùng implement một interface thì inject thế nào?"
level: mid
access: pro
order: 170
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

Spring tìm bean theo kiểu. Có nhiều ứng viên mà không chỉ rõ thì app lỗi lúc khởi động với `NoUniqueBeanDefinitionException`. Chỉ rõ bằng `@Primary`, `@Qualifier`, hoặc inject tất cả qua `List<T>`.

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

## 1. Lỗi "required a single bean, but 2 were found"

App đang chạy tốt với `CardGateway`. Bạn thêm `WalletGateway` cùng implement `PaymentGateway`, khởi động lại thì Boot dừng với dòng báo trên. Constructor nào nhận `PaymentGateway` giờ cũng có hai ứng viên, và Spring báo lỗi chứ không đoán.

Nếu phần lớn code vẫn thanh toán bằng thẻ, đặt `@Primary` lên `CardGateway`. Chỗ nào cần ví điện tử thì ghi `@Qualifier("walletGateway")` ở tham số.

## 2. `@Qualifier` được xét trước `@Primary`

`@Primary` là mặc định cho những chỗ inject không nói gì. `@Qualifier` là yêu cầu của riêng một chỗ, nên có cả hai thì `@Qualifier` thắng và không có lỗi.

Không có cả hai thì Spring so tên tham số với tên bean, ví dụ tham số `walletGateway` nhận bean `walletGateway`. Không trùng tên nào thì báo lỗi.

## 3. Inject `List` để chọn cổng thanh toán lúc chạy

Khi khách tự chọn cổng, `PaymentService` cần cả hai bean:

```java
@Service class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {
        byCode = gateways.stream().collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
}
```

Spring gom mọi `PaymentGateway` vào list, constructor xếp chúng theo `code()`. Thêm cổng mới chỉ cần thêm một bean, không phải sửa `switch`.

## Câu hỏi nối tiếp

- **Dependency có thể không tồn tại thì sao?** Inject `ObjectProvider<T>` rồi gọi `getIfAvailable()`, thiếu bean không gây lỗi.
- **Thay bean trong test bằng gì?** `@MockitoBean`; `@MockBean` đã bị gỡ ở Boot 4.
- **Bẫy:** Dựa vào tên tham số để chọn bean vẫn chạy, cho tới khi có người đổi tên tham số và app không khởi động được. Ghi `@Qualifier` cho rõ.
