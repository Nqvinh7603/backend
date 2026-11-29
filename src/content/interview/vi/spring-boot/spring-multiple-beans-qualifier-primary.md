---
title: "Có hai bean cùng implement một interface thì inject thế nào?"
level: mid
access: free
order: 150
subtopic: ioc-beans
tags: [di, qualifier, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency]
---

## Trả lời ngắn

Spring tìm bean **theo kiểu** trước; nhiều ứng viên mà không chỉ rõ thì khởi động lỗi **`NoUniqueBeanDefinitionException`**. Bốn cách: **`@Primary`** cho bean mặc định, **`@Qualifier("tên")`** tại điểm inject, đặt tên tham số trùng tên bean (dự phòng cuối), hoặc inject cả **`List<T>`/`Map<String, T>`** khi thật sự cần nhiều implementation.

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

## Tóm tắt

- Nhiều bean cùng kiểu mà không chỉ rõ: `NoUniqueBeanDefinitionException`.
- `@Primary` cho mặc định, `@Qualifier` khi caller chọn.
- `@Qualifier` thắng `@Primary`.
- Cần tất cả: inject `List`/`Map`, có thể sắp bằng `@Order`.

## Câu hỏi nối tiếp

- **Dependency tuỳ chọn hoặc lấy trễ?** `ObjectProvider<T>`: không lỗi khi bean không tồn tại.
- **Test thay bean thế nào?** `@MockitoBean` (thay cho `@MockBean` đã bị gỡ ở Boot 4) thay theo kiểu; nhiều ứng viên cũng cần qualifier.
- **`Map<String, T>` lấy key từ đâu?** Tên bean.
- **Bẫy:** "Đặt tên field khác là đủ." Đó chỉ là dự phòng cuối, dễ vỡ khi ai đó đổi tên; nên dùng qualifier tường minh.
