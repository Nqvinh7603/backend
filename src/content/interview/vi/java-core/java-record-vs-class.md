---
title: "Record là gì, khác class thường thế nào và có dùng làm JPA entity được không?"
level: junior
access: pro
order: 440
subtopic: classes-enums-records
tags: [record, java-17, jpa]
posts: [java-17-21-record-sealed-pattern-matching]
related: [sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
quiz:
  question: "Vì sao không nên dùng record làm JPA entity?"
  options:
    - "Record không tự sinh `equals`/`hashCode`, nên Hibernate so sai entity"
    - "Record không chứa được field kiểu `String` hay `List`"
    - "Record chỉ có từ Java 21, nên Hibernate 6 chưa hỗ trợ"
    - "Record `final`, immutable, thiếu no-arg constructor mà Hibernate cần"
  answer: 3
  why: "Record là class `final`, field `final`, không có no-arg constructor, trái với cách Hibernate tạo proxy và cập nhật trạng thái. Record vẫn rất hợp cho DTO và projection."
  wrong:
    - "Record tự sinh `equals`, `hashCode` và `toString` từ mọi component."
    - "Component của record nhận kiểu nào cũng được, kể cả `String` và `List`."
    - "Record chính thức từ Java 16, và Hibernate vẫn dùng record tốt cho DTO, projection."
---

## Trả lời ngắn

**Record** (từ Java 16) là class chỉ để **mang dữ liệu không đổi**: khai báo các field một lần, compiler tự sinh phần còn lại.

```mermaid
flowchart TD
  R["record Money(amount, currency)"] --> F["field private final"]
  R --> C["canonical constructor<br/>accessor amount()"]
  R --> Q["equals, hashCode, toString"]
  R -->|"dùng làm"| D["DTO, projection, value object"]
  R -.->|"không làm"| J["JPA entity"]
```

**3 ý phải nói:**

1. Tự sinh constructor, getter, `equals`, `hashCode`, `toString`.
2. Rất hợp làm DTO, không nên làm JPA entity.
3. Chỉ shallow immutable: list bên trong vẫn sửa được.

## 1. Record sinh sẵn những gì?

Giống mua đồ ăn làm sẵn: khai báo `record Money(amount, currency)` là có đủ mọi thứ.

```java
record Money(BigDecimal amount, String currency) {
    Money {   // kiểm tra dữ liệu ngay khi tạo
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
    }
}
new Money(BigDecimal.TEN, "VND").amount(); // getter là amount(), không có get
```

## 2. Record khác class thường ở đâu?

| | Record | Class thường |
|---|---|---|
| Kế thừa class khác | Không | Có |
| Thêm field riêng | Không | Có |
| Implement interface | Có | Có |

## 3. Vì sao không làm JPA entity?

- Hibernate cần constructor không tham số và tạo class con (proxy); record là `final`.
- Entity thay đổi trạng thái liên tục, record thì không đổi.

## Câu hỏi nối tiếp

- **Làm sao cho list trong record không sửa được?** Dùng `List.copyOf` trong constructor.
- **Jackson đọc record được không?** Được, từ Jackson 2.12.
- **Bẫy:** "Record chỉ là cú pháp rút gọn." Nó còn cho phép tách dữ liệu trong pattern matching (`switch`).
