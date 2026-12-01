---
title: "Entity, value object và aggregate trong DDD là gì? Thiết kế ranh giới aggregate thế nào?"
level: mid
access: free
order: 710
subtopic: ddd
tags: [ddd, aggregate, value-object]
posts: [ddd-va-cau-truc-package]
related: [ddd-application-vs-domain-service, ddd-bounded-context-integration, domain-model-vs-jpa-entity]
quiz:
  question: "Đặt hàng cần tạo aggregate `Order` và trừ tồn ở aggregate `Inventory`. Theo quy tắc aggregate, nên làm thế nào?"
  options:
    - "Một transaction sửa cả hai để luôn nhất quán tức thời"
    - "Gộp `Inventory` vào `Order` thành một aggregate lớn"
    - "Mỗi transaction sửa một aggregate, cái còn lại cập nhật qua event"
    - "`Order` giữ tham chiếu object tới `Inventory` và sửa thẳng nó"
  answer: 2
  why: "Một transaction sửa một aggregate; giữa các aggregate tham chiếu bằng id và nhất quán cuối cùng. Sửa cả hai trong một transaction làm aggregate phình và tranh lock."
---

## Trả lời ngắn

**Entity** có **danh tính** (bằng nhau khi cùng id), **value object** bằng nhau khi **mọi giá trị bằng nhau** và nên bất biến. **Aggregate** là cụm entity/value object **được một aggregate root bảo vệ**: mọi thay đổi đi qua root.

```mermaid
flowchart TD
  X["Code bên ngoài"] -->|"chỉ gọi qua root"| R["Order: aggregate root"]
  R --> L["OrderLine: entity"]
  R --> V["Money: value object"]
  R -->|"tham chiếu bằng id"| C["Customer: aggregate khác"]
```

**3 ý phải nói:**

1. **Entity** bằng nhau khi **cùng id**; **value object** bằng nhau khi mọi giá trị bằng nhau và nên **bất biến** (`Money`, `Address`).
2. **Aggregate** là cụm có **root**, là ranh giới nhất quán; **mọi thay đổi đi qua root**.
3. **Một transaction sửa một aggregate**; aggregate nhỏ, tham chiếu nhau **bằng id**, nhất quán cuối cùng giữa chúng.

## 1. Ba khái niệm khác nhau thế nào?

| Khái niệm | Bằng nhau khi | Đổi được | Ví dụ |
|---|---|---|---|
| Entity | cùng id | Có | `Order`, `Customer` |
| Value object | cùng mọi giá trị | Không (bất biến) | `Money`, `Address` |
| Aggregate | (là một cụm) | qua root | `Order` + các `OrderLine` |

## 2. Code trông thế nào?

```java
public record Money(BigDecimal amount, Currency currency) {
    public Money { if (amount.signum() < 0) throw new IllegalArgumentException("negative"); }
    public Money plus(Money o) { requireSame(o); return new Money(amount.add(o.amount), currency); }
}

public class Order {                                // aggregate root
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

`Money` tránh **primitive obsession** (lạm dụng kiểu nguyên thuỷ): validate tại một chỗ, không thể cộng VND với USD.

## 3. Vẽ ranh giới aggregate theo quy tắc nào?

Theo Vaughn Vernon:
1. **Bao quanh invariant thật sự** cần nhất quán ngay (tổng tiền đơn = tổng dòng), không phải mọi quan hệ trong ERD.
2. **Aggregate nhỏ**: `Customer` không chứa mọi `Order`; aggregate to gây tranh chấp lock và load chậm.
3. **Tham chiếu aggregate khác bằng id** (`CustomerId`), không bằng object.
4. **Nhất quán cuối cùng giữa các aggregate**: đặt hàng xong phát domain event để trừ tồn kho ở `Inventory` trong transaction riêng.

## Câu hỏi nối tiếp

- **Ánh xạ JPA thế nào?** Value object qua `@Embeddable`/record; aggregate root có repository, entity con thì không.
- **Hai người cùng sửa một aggregate?** Optimistic locking với `@Version` trên root.
- **Kể kinh nghiệm thế nào?** Một lần aggregate quá to gây deadlock/lock contention và cách đã tách.
- **Bẫy:** "Aggregate = bảng cha với các bảng con theo ERD." Ranh giới đến từ invariant nghiệp vụ, không từ khoá ngoại.
