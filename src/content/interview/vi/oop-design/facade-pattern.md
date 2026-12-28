---
title: "Facade pattern là gì? Khác Adapter ở đâu, và lạm dụng thì thành gì?"
level: junior
access: pro
order: 410
subtopic: structural-patterns
tier: extended
tags: [design-pattern, structural, facade]
posts: []
related: [adapter-pattern-vs-facade-decorator, proxy-vs-decorator-pattern, layered-architecture-entity-dto]
quiz:
  question: "`CheckoutFacade.placeOrder()` gọi kho, thanh toán, giao hàng; dần dần nó còn tự tính giảm giá và chặn khách nợ. Vấn đề là gì?"
  options:
    - "Không sao: facade là nơi hợp lý để gom luật nghiệp vụ"
    - "Facade phải dịch interface của từng service, nên nó đang làm sai việc"
    - "Facade đang thành god class; luật nghiệp vụ nên nằm ở domain"
    - "Facade chỉ được gọi một subsystem, nên phải tách thành ba facade"
  answer: 2
  why: "Facade chỉ nên điều phối lời gọi. Khi luật nghiệp vụ dồn vào đó, nó thành god class khó test; dịch interface là việc của Adapter, không phải Facade."
  wrong:
    - "Facade chỉ nên điều phối lời gọi. Luật dồn vào đó thì khó test và không dùng lại được ở luồng khác."
    - "Dịch interface là việc của Adapter. Facade chỉ tạo một cửa vào gọn cho nhiều class."
    - "Facade sinh ra để gọi nhiều subsystem sau một cửa vào; gọi ba service là đúng việc của nó."
---

## Trả lời ngắn

Facade gom lời gọi tới nhiều class vào một method. Adapter đổi interface có sẵn cho khớp nơi gọi. Facade ôm luật nghiệp vụ sẽ thành god class.

```mermaid
flowchart TD
  C["Controller"] -->|"placeOrder()"| F["CheckoutFacade"]
  F --> I["InventoryService"]
  F --> P["PaymentService"]
  F --> S["ShippingService"]
```

**3 ý phải nói:**

1. Facade giấu thứ tự gọi nhiều class.
2. Adapter làm khớp interface, Facade làm gọn cách gọi.
3. Facade chỉ điều phối, không chứa luật.

## 1. `placeOrder()` gom bốn bước đặt hàng

Controller nhận `POST /checkout` và chỉ gọi `placeOrder`. Giữ hàng, trừ tiền, tạo đơn và đặt giao hàng đều nằm sau lời gọi đó. App mobile hay job nhập đơn cũng gọi lại được method này, không phải chép bốn bước.

```java
public OrderId placeOrder(Cart cart, PaymentInfo pay) {
    inventory.reserve(cart.items());                 // 1. giữ hàng
    var charge = payment.charge(cart.total(), pay);  // 2. trừ tiền
    var order = orders.create(cart, charge);         // 3. tạo đơn
    shipping.schedule(order);                        // 4. đặt giao hàng
    return order.id();
}
```

Trong thư viện, `JdbcTemplate` là ví dụ dễ thấy: một lời gọi `query(...)` lo việc mở connection, duyệt `ResultSet` và đóng tài nguyên. SLF4J cũng là facade, đứng trước Logback hoặc Log4j2.

Nếu cổng thanh toán có method `pay(cents)` còn code của bạn cần `charge(Money)`, class đứng giữa để chuyển đổi là Adapter. Xem thêm [Adapter khác Facade, Decorator thế nào](https://steelreed.com/interview/oop-design/adapter-pattern-vs-facade-decorator/).

## 2. Luật giảm giá trong facade biến nó thành god class

Thêm vài dòng tính giảm giá vào `placeOrder` rất tiện, rồi tới lượt luật chặn khách nợ. Lúc đó muốn test một mức giảm phải mock cả kho, thanh toán và giao hàng, còn luồng báo giá không dùng lại được luật này.

Đưa luật giảm giá về `Cart` hoặc một class domain riêng, facade chỉ gọi tới. Facade đã quá dài thì tách theo use case, ví dụ `CheckoutFacade` và `RefundFacade`.

## Câu hỏi nối tiếp

- **Đặt `@Transactional` ở facade được không?** Được, cho các bước ghi cùng một DB. Tiền đã trừ qua cổng thanh toán thì không rollback theo, phải gọi hoàn tiền.
- **Facade khác Mediator?** Facade phục vụ code gọi từ ngoài vào. Mediator điều phối các object cần trao đổi với nhau.
- **Bẫy:** Facade không cấm gọi thẳng class bên dưới. Ép mọi lời gọi đi qua nó thì facade đầy method chỉ chuyển tiếp.
