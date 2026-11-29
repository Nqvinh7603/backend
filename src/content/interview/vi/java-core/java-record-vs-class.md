---
title: "Record là gì, khác class thường thế nào và có dùng làm JPA entity được không?"
level: junior
access: free
order: 440
subtopic: classes-enums-records
tags: [record, java-17, jpa]
posts: [java-17-21-record-sealed-pattern-matching]
related: [sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
---

## Trả lời ngắn

**Record** (Java 16) là class **mang dữ liệu bất biến**: khai báo component một lần, compiler sinh field `private final`, constructor, accessor `name()`, `equals`/`hashCode`/`toString`. Record ngầm `final`, không thêm instance field được. **Không nên làm JPA entity**, nhưng **rất hợp làm DTO và projection**.

## 1. Record sinh sẵn những gì?

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                               // compact constructor: validate
        Objects.requireNonNull(amount);
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
        currency = currency.toUpperCase();
    }
    public Money plus(Money o) { return new Money(amount.add(o.amount), currency); }
}
```

- **Field `private final`** cho mỗi component.
- **Constructor đầy đủ** (canonical constructor).
- **Accessor** `amount()`, không có tiền tố `get`.
- **`equals`, `hashCode`, `toString`** dựa trên mọi component.

## 2. Record khác class thường ở đâu?

| Tiêu chí | Record | Class thường |
|---|---|---|
| Kế thừa class khác | Không (đã kế thừa `java.lang.Record`) | Có |
| `final` | Luôn luôn | Tuỳ |
| Instance field thêm | Không | Có |
| Implement interface, method, static field | Có | Có |

## 3. Vì sao không làm JPA entity?

- **Proxy và constructor**: Hibernate cần constructor không tham số và tạo proxy subclass để lazy load; record `final`, không có no-arg constructor.
- **Vòng đời**: entity đổi trạng thái (dirty checking, `@Version`, id sinh sau persist); record bất biến.
- **`equals`/`hashCode`**: theo mọi field không hợp với entity (nên theo id hoặc business key).

## 4. Trong tầng persistence, record dùng ở đâu?

- **DTO projection**: `select new com.acme.OrderSummary(o.id, o.total) from Order o`, hoặc projection của Spring Data.
- **`@Embeddable`**: Hibernate 6.2+ hỗ trợ record embeddable; value object như `Money`.
- **Khác**: kết quả JDBC (`JdbcClient`, `RowMapper`), request/response DTO, message Kafka, key của map/cache.

## Tóm tắt

- Record = dữ liệu bất biến, ít code, `equals` đúng sẵn.
- Luôn `final`, không thêm instance field, accessor là `x()`.
- Không làm entity; làm DTO, projection, value object.
- Chỉ bất biến nông: copy collection trong compact constructor.

## Câu hỏi nối tiếp

- **Record có bất biến hoàn toàn?** Không, component `List` vẫn sửa được; dùng `List.copyOf` trong compact constructor.
- **Record khác Lombok `@Value`?** Record là tính năng ngôn ngữ, dùng được record pattern trong `switch`; Lombok linh hoạt hơn (builder, kế thừa).
- **Jackson đọc record được không?** Jackson 2.12+ deserialize trực tiếp qua canonical constructor.
- **Bẫy:** "Record chỉ là cú pháp rút gọn." Nó là hợp đồng ngữ nghĩa: state = các component, cho phép tách (deconstruct) trong pattern matching.
