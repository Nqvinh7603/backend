---
title: "Facade pattern là gì? Khác Adapter ở đâu, và lạm dụng thì thành gì?"
level: junior
access: free
order: 410
subtopic: structural-patterns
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
---

## Trả lời ngắn

**Facade** là **một cửa vào đơn giản** cho cả một subsystem: người gọi chỉ gọi một method, facade lo gọi nhiều class bên dưới theo đúng thứ tự. Khác **Adapter**: Adapter **đổi interface** của một thứ có sẵn, Facade **tạo interface mới gọn hơn** cho nhiều thứ.

```mermaid
flowchart TD
  C["Controller"] -->|"placeOrder()"| F["CheckoutFacade"]
  F --> I["InventoryService"]
  F --> P["PaymentService"]
  F --> S["ShippingService"]
```

**3 ý phải nói:**

1. Facade **giấu độ phức tạp** của nhiều class sau một method; người gọi không cần biết thứ tự gọi.
2. Adapter **làm cho tương thích** (một interface sang interface khác); Facade **làm cho đơn giản** (nhiều class thành một cửa).
3. Lạm dụng thành **god facade**: luật nghiệp vụ dồn vào, phình to, khó test; facade chỉ nên **điều phối**.

## 1. Facade trông thế nào trong code?

```java
public class CheckoutFacade {
    public OrderId placeOrder(Cart cart, PaymentInfo pay) {
        inventory.reserve(cart.items());               // 1. giữ hàng
        var charge = payment.charge(cart.total(), pay); // 2. trừ tiền
        var order = orders.create(cart, charge);        // 3. tạo đơn
        shipping.schedule(order);                       // 4. đặt giao hàng
        return order.id();
    }
}
```

Controller chỉ gọi `placeOrder`. Đổi thứ tự hay thêm bước thì sửa một chỗ. Class bên dưới vẫn gọi trực tiếp được khi cần: facade không cấm, chỉ tiện hơn.

## 2. Khác Adapter ở đâu?

| Tiêu chí | Facade | Adapter |
|---|---|---|
| Bọc mấy thứ | nhiều class / cả subsystem | thường một class (SDK, API cũ) |
| Interface | mới, gọn hơn | đúng interface code mình mong đợi |
| Mục đích | đơn giản hoá | làm cho tương thích |

Chi tiết Adapter xem [Adapter khác Facade, Decorator thế nào](/interview/oop-design/adapter-pattern-vs-facade-decorator/).

## 3. Ví dụ thật trong Java?

- **SLF4J** (Simple Logging **Facade** for Java): code gọi `log.info(...)`, không biết bên dưới là Logback hay Log4j2.
- **`JdbcTemplate`** của Spring: một lời gọi `query(...)` thay cho tự mở `Connection`, `PreparedStatement`, duyệt `ResultSet`, đóng tài nguyên và dịch `SQLException`.
- **Application service** trong kiến trúc nhiều tầng thường đóng vai facade cho controller.

## 4. Lạm dụng thì thành gì?

- **God facade**: một `OrderFacade` vài nghìn dòng, mọi controller đều gọi vào, ai sửa cũng đụng nhau.
- **Luật nghiệp vụ lọt vào facade**: tính giảm giá, kiểm hạn mức nằm trong facade thay vì trong domain; test phải mock cả subsystem.
- **Facade bọc facade**: thêm một lớp chỉ để chuyển tiếp lời gọi, không giấu được gì.

Cách sửa: tách facade theo use case (`CheckoutFacade`, `RefundFacade`), đẩy luật xuống domain, facade chỉ giữ thứ tự gọi.

## Câu hỏi nối tiếp

- **SLF4J là facade hay adapter?** Cả hai: API phía trước là facade; mỗi binding phía sau (ví dụ `slf4j-reload4j`) là adapter sang một thư viện log cụ thể.
- **Facade có giữ transaction không?** Thường có: `@Transactional` đặt ở method facade/application service để cả use case commit hoặc rollback cùng nhau.
- **Facade khác Mediator?** Facade là cửa một chiều từ ngoài vào; Mediator điều phối các object nói chuyện **với nhau**, chúng biết tới mediator.
- **Bẫy:** "Có facade thì không được gọi thẳng class bên dưới." Facade chỉ là đường tắt, không phải bức tường.
