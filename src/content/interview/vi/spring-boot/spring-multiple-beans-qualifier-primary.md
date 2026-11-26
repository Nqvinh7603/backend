---
title: "Có hai bean cùng implement một interface thì inject thế nào?"
level: mid
access: free
order: 40
tags: [di, qualifier, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency]
---

## Trả lời ngắn

Spring resolve theo kiểu trước; nếu có nhiều ứng viên mà không chỉ rõ thì khởi động lỗi `NoUniqueBeanDefinitionException`. Có bốn cách: đánh `@Primary` cho bean mặc định, dùng `@Qualifier("tên")` tại điểm inject, đặt tên tham số trùng tên bean (fallback), hoặc inject cả `List<T>`/`Map<String, T>` khi thật sự cần nhiều implementation như Strategy pattern.

## Giải thích sâu

Thứ tự Spring dùng để chọn khi nhiều bean cùng kiểu: `@Qualifier` khớp → bean `@Primary` → bean có `@Priority` cao nhất → tên bean trùng tên tham số/field. Nếu vẫn không chọn được thì ném lỗi.

```java
interface PaymentGateway { String code(); Result pay(Order o); }

@Service class VnpayGateway implements PaymentGateway { public String code() { return "VNPAY"; } /*...*/ }
@Service class MomoGateway implements PaymentGateway { public String code() { return "MOMO"; } /*...*/ }

@Service
class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {
        this.byCode = gateways.stream()
            .collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
    Result pay(Order o) { return byCode.get(o.method()).pay(o); }
}
```

Cách này thay cho `switch` dài: thêm cổng mới chỉ cần thêm một bean, đúng Open/Closed. Nếu muốn có thứ tự (chain of responsibility), dùng `@Order` trên các bean; `List` sẽ được sắp theo đó.

Dùng `@Primary` khi có một implementation "mặc định" rõ ràng (ví dụ `DataSource` chính), còn `@Qualifier` khi caller chủ động chọn. Có thể tự định nghĩa annotation có meta-annotation `@Qualifier` để tránh chuỗi string rải rác.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: `@Primary` và `@Qualifier` cùng tồn tại thì `@Qualifier` thắng tại điểm inject.
- Ý ghi điểm: `ObjectProvider<T>` cho dependency tuỳ chọn hoặc lấy lazy, tránh lỗi khi bean không tồn tại.
- Trong test, `@MockitoBean` (Spring Boot 3.4+) thay thế bean theo kiểu; với nhiều ứng viên cũng cần qualifier.
- **Hiểu lầm thường gặp:** "đặt tên field khác là đủ". Nó chỉ là fallback cuối và dễ vỡ khi ai đó đổi tên; nên dùng qualifier tường minh.
