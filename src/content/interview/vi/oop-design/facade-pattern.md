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

**Facade** là **một cửa vào đơn giản** cho cả cụm class: gọi một method, facade lo phần còn lại. **Adapter đổi interface**, **Facade tạo interface gọn hơn**.

```mermaid
flowchart TD
  C["Controller"] -->|"placeOrder()"| F["CheckoutFacade"]
  F --> I["InventoryService"]
  F --> P["PaymentService"]
  F --> S["ShippingService"]
```

**3 ý phải nói:**

1. Facade giấu thứ tự gọi nhiều class.
2. Adapter làm tương thích, Facade làm đơn giản.
3. Facade chỉ điều phối, không chứa luật.

## 1. Facade trông thế nào?

Giống quầy lễ tân khách sạn: bạn chỉ nói "cho tôi nhận phòng", lễ tân tự lo phòng, thẻ từ, hành lý.

```java
public OrderId placeOrder(Cart cart, PaymentInfo pay) {
    inventory.reserve(cart.items());                 // 1. giữ hàng
    var charge = payment.charge(cart.total(), pay);  // 2. trừ tiền
    var order = orders.create(cart, charge);         // 3. tạo đơn
    shipping.schedule(order);                        // 4. đặt giao hàng
    return order.id();
}
```

## 2. Ví dụ thật trong Java?

- **SLF4J**: code gọi `log.info(...)`, không biết bên dưới là Logback hay Log4j2.
- **`JdbcTemplate`**: một lời gọi `query(...)` thay cho tự mở connection, duyệt `ResultSet`, đóng tài nguyên.
- **Application service** thường đóng vai facade cho controller.

## 3. Lạm dụng thì thành gì?

- **God facade**: một `OrderFacade` vài nghìn dòng, ai sửa cũng đụng nhau.
- **Luật nghiệp vụ lọt vào facade** (tính giảm giá, chặn khách nợ): khó test, phải mock cả hệ thống.
- **Facade bọc facade** chỉ để chuyển tiếp lời gọi.

Sửa: tách facade theo use case, đẩy luật xuống domain. Chi tiết Adapter ở [Adapter khác Facade, Decorator thế nào](https://steelreed.com/interview/oop-design/adapter-pattern-vs-facade-decorator/).

## Câu hỏi nối tiếp

- **Facade có giữ transaction không?** Thường có: `@Transactional` ở method facade để cả use case commit hay rollback cùng nhau.
- **Facade khác Mediator?** Facade là cửa từ ngoài vào; Mediator điều phối các object nói chuyện với nhau.
- **Bẫy:** "Có facade thì không được gọi thẳng class bên dưới." Facade chỉ là đường tắt, không phải bức tường.
