---
title: "Entity, value object và aggregate trong DDD là gì? Thiết kế ranh giới aggregate thế nào?"
level: mid
access: free
order: 310
tags: [ddd, aggregate, value-object]
posts: [ddd-va-cau-truc-package]
related: [ddd-application-vs-domain-service, ddd-bounded-context-integration, domain-model-vs-jpa-entity]
---

## Trả lời ngắn

Entity có danh tính tồn tại xuyên suốt vòng đời (`Order` với `orderId`), hai entity bằng nhau khi cùng id. Value object không có danh tính, bằng nhau khi mọi giá trị bằng nhau, và nên bất biến (`Money`, `Address`, `DateRange`). Aggregate là một cụm entity/value object được bảo vệ bởi một aggregate root, là ranh giới nhất quán: mọi thay đổi đi qua root, và một transaction chỉ nên sửa một aggregate.

## Giải thích sâu

```java
public record Money(BigDecimal amount, Currency currency) {
    public Money { if (amount.signum() < 0) throw new IllegalArgumentException("negative"); }
    public Money plus(Money o) { requireSame(o); return new Money(amount.add(o.amount), currency); }
}

public class Order {                       // aggregate root
    private final OrderId id;
    private final List<OrderLine> lines = new ArrayList<>();
    private OrderStatus status;
    public void addLine(ProductId p, int qty, Money price) {
        if (status != OrderStatus.DRAFT) throw new OrderNotEditableException(id);
        if (lines.size() >= 100) throw new TooManyLinesException(id);
        lines.add(new OrderLine(p, qty, price));    // invariant giữ trong root
    }
}
```

### Quy tắc thiết kế ranh giới aggregate (Vaughn Vernon)
1. **Bao quanh invariant thật sự** cần nhất quán ngay lập tức (tổng tiền đơn = tổng dòng), không phải mọi quan hệ trong ERD.
2. **Aggregate nhỏ**: `Customer` không chứa danh sách mọi `Order`; aggregate to làm tranh chấp lock và load chậm.
3. **Tham chiếu aggregate khác bằng id** (`CustomerId`), không bằng object.
4. **Nhất quán cuối cùng giữa các aggregate**: đặt hàng xong phát domain event để trừ tồn kho ở aggregate `Inventory` trong transaction riêng.

Value object giúp tránh "primitive obsession": `Money` thay vì `BigDecimal` + `String currency` rời rạc, validate tại một chỗ và không thể cộng VND với USD.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ánh xạ JPA: value object qua `@Embeddable`/record; aggregate root có repository, entity con thì không.
- Hay hỏi tiếp: hai người cùng sửa một aggregate? Optimistic locking với `@Version` trên root.
- Senior: kể một lần aggregate quá to gây deadlock/lock contention và cách tách.
- **Hiểu lầm thường gặp:** "Aggregate = một bảng cha với các bảng con theo ERD". Ranh giới đến từ invariant nghiệp vụ, không từ khoá ngoại.
