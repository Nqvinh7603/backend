---
title: "Có hai bean cùng implement một interface thì inject thế nào?"
level: mid
access: free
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
---

## Trả lời ngắn

Spring tìm bean **theo kiểu**; nhiều ứng viên mà không chỉ rõ thì khởi động lỗi **`NoUniqueBeanDefinitionException`**. Chỉ rõ bằng **`@Primary`**, **`@Qualifier`**, tên tham số, hoặc inject cả **`List<T>`/`Map<String, T>`**.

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

1. Nhiều bean cùng kiểu mà không chỉ rõ: **`NoUniqueBeanDefinitionException`** lúc khởi động.
2. **`@Primary`** cho bean mặc định, **`@Qualifier`** khi caller chọn; **`@Qualifier` thắng `@Primary`**; tên tham số chỉ là dự phòng cuối.
3. Cần tất cả implementation: inject **`List`/`Map`** (Strategy pattern), sắp thứ tự bằng `@Order`.

## 1. Spring chọn bean theo thứ tự nào?

1. `@Qualifier` khớp.
2. Bean `@Primary`.
3. Bean có `@Priority` cao nhất.
4. Tên bean trùng tên tham số/field.

Vẫn không chọn được thì ném lỗi.

## 2. Khi nào `@Primary`, khi nào `@Qualifier`?

| Cách | Dùng khi |
|---|---|
| `@Primary` | Có một implementation mặc định rõ ràng (ví dụ `DataSource` chính) |
| `@Qualifier` | Caller chủ động chọn cái nó cần |
| `List`/`Map` | Cần tất cả, chọn lúc runtime (Strategy) |

Hai cái cùng có thì **`@Qualifier` thắng** tại điểm inject. Có thể tự tạo annotation mang meta-annotation `@Qualifier` để khỏi rải chuỗi string.

## 3. Strategy pattern với List trông thế nào?

```java
@Service
class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {             // VnpayGateway, MomoGateway...
        this.byCode = gateways.stream().collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
    Result pay(Order o) { return byCode.get(o.method()).pay(o); }  // không cần switch
}
```

Thêm cổng mới chỉ cần thêm một bean, đúng nguyên tắc **Open/Closed** (mở để mở rộng, đóng để sửa). Cần thứ tự (chain of responsibility) thì đặt `@Order` trên bean; `List` được sắp theo đó.

## Câu hỏi nối tiếp

- **Dependency tuỳ chọn hoặc lấy trễ?** `ObjectProvider<T>`: không lỗi khi bean không tồn tại.
- **Test thay bean thế nào?** `@MockitoBean` (thay cho `@MockBean` đã bị gỡ ở Boot 4) thay theo kiểu; nhiều ứng viên cũng cần qualifier.
- **`Map<String, T>` lấy key từ đâu?** Tên bean.
- **Bẫy:** "Đặt tên field khác là đủ." Đó chỉ là dự phòng cuối, dễ vỡ khi ai đó đổi tên; nên dùng qualifier tường minh.
