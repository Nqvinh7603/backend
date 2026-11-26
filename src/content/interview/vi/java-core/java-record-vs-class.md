---
title: "Record là gì, khác class thường thế nào và có dùng làm JPA entity được không?"
level: junior
access: free
order: 1030
tags: [record, java-17, jpa]
posts: [java-17-21-record-sealed-pattern-matching]
related: [sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
---

## Trả lời ngắn

Record (Java 16) là class mang dữ liệu bất biến: khai báo các component một lần, compiler sinh field `private final`, constructor đầy đủ, accessor `name()` (không có tiền tố `get`), `equals`, `hashCode`, `toString` dựa trên toàn bộ component. Record ngầm là `final`, kế thừa `java.lang.Record`, không thêm được instance field ngoài component, nhưng implement interface và có method, static field được. Không nên dùng record làm JPA entity, nhưng rất hợp làm DTO và projection.

## Giải thích sâu

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                   // compact constructor: validate
        Objects.requireNonNull(amount);
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
        currency = currency.toUpperCase();
    }
    public Money plus(Money o) { return new Money(amount.add(o.amount), currency); }
}
```

### Vì sao không làm JPA entity
- JPA/Hibernate cần constructor không tham số và thường tạo proxy subclass cho lazy loading; record là `final` và không có no-arg constructor.
- Entity có vòng đời và trạng thái thay đổi (dirty checking, `@Version`, id sinh sau khi persist); record bất biến.
- `equals/hashCode` theo mọi field không hợp với entity (nên theo id hoặc business key).

### Record dùng được ở đâu trong tầng persistence
- DTO projection: `select new com.acme.OrderSummary(o.id, o.total) from Order o` hoặc Spring Data interface/record projection.
- `@Embeddable` (Hibernate 6.2+ hỗ trợ record embeddable), value object như `Money`.
- Kết quả JDBC (`JdbcClient`, `RowMapper`), request/response DTO, message Kafka, key của map/cache.

## Mẹo trả lời / Câu hỏi nối tiếp

- Record chỉ bất biến nông: component là `List` vẫn sửa được, nên copy bằng `List.copyOf` trong compact constructor.
- Nối tiếp: "Record với Lombok `@Value` khác gì?" → record là tính năng ngôn ngữ, hỗ trợ record pattern trong `switch`; Lombok linh hoạt hơn (builder, kế thừa).
- Jackson 2.12+ deserialize record trực tiếp qua canonical constructor.
- **Hiểu lầm thường gặp:** record chỉ là cú pháp rút gọn. Nó còn là một hợp đồng ngữ nghĩa: state = các component, cho phép deconstruction trong pattern matching.
