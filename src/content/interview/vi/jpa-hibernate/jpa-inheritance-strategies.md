---
title: "JPA có những chiến lược kế thừa nào? @MappedSuperclass khác gì?"
level: mid
access: pro
order: 340
subtopic: relationships
tier: extended
tags: [inheritance, mapping]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby]
quiz:
  question: "`BaseEntity` (id, createdAt) đánh `@MappedSuperclass`, `Order` và `Product` kế thừa nó. Schema DB trông thế nào?"
  options:
    - "Một bảng `base_entity` chung, có cột discriminator"
    - "Bảng `base_entity` và hai bảng con join bằng primary key"
    - "Hai bảng con và một view `base_entity` gộp chúng lại"
    - "Chỉ `orders` và `products`, mỗi bảng tự có cột id, created_at"
  answer: 3
  why: "`@MappedSuperclass` chỉ là kế thừa ở mức Java: field được chép vào bảng của từng lớp con, không có bảng cha. Bảng chung có discriminator là `SINGLE_TABLE`, join theo primary key là `JOINED`."
  wrong:
    - "Bảng chung có discriminator là chiến lược `SINGLE_TABLE` của `@Inheritance`. `@MappedSuperclass` không tạo bảng nào cho lớp cha."
    - "Bảng cha cộng bảng con join theo primary key là chiến lược `JOINED`. Ở đây lớp cha không phải entity nên không có bảng."
    - "Hibernate không tạo view nào; `BaseEntity` chỉ tồn tại ở Java, field của nó được chép vào bảng từng lớp con."
---

## Trả lời ngắn

`SINGLE_TABLE` gộp lớp con vào một bảng. `JOINED` chia mỗi lớp một bảng, nối bằng primary key. `TABLE_PER_CLASS` cho mỗi lớp con một bảng đủ cột. `@MappedSuperclass` chỉ chia sẻ field.

```mermaid
flowchart TD
  Q{"Cần query mọi loại cùng lúc?"} -->|"không, chỉ dùng chung field"| MS["@MappedSuperclass"]
  Q -->|"có"| D{"Lớp con khác nhau nhiều?"}
  D -->|"ít cột"| S["SINGLE_TABLE"]
  D -->|"nhiều, cần NOT NULL"| J["JOINED"]
```

**3 ý phải nói:**

1. `SINGLE_TABLE` nhanh nhất, cột lớp con phải nullable.
2. `JOINED` chặt hơn nhưng đọc phải join.
3. `@MappedSuperclass` chỉ là kế thừa trong Java.

## 1. `SINGLE_TABLE` lưu mọi loại thanh toán trong một bảng

Câu `select p from Payment p` phải trả về cả thanh toán thẻ lẫn chuyển khoản. Với `SINGLE_TABLE`, Hibernate đọc đúng một bảng rồi nhìn cột `type` để biết tạo object lớp nào:

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }

@Entity @DiscriminatorValue("CARD")
class CardPayment extends Payment { String last4; }   // dòng có type = 'CARD'
```

Dòng chuyển khoản không có `last4`, nên cột này không đặt `NOT NULL` được. Lớp con chỉ thêm vài cột thì nên chọn cách này, vì đọc không phải join.

## 2. `JOINED` giữ được `NOT NULL` nhưng phải join

Mỗi lớp con có bảng riêng chứa cột của nó, dùng chung primary key với bảng `payment`. `last4` nằm trong bảng `card_payment` nên đặt `NOT NULL` được. Đổi lại, đọc một `CardPayment` phải join hai bảng, còn đọc mọi `Payment` thì join hết các bảng con. Chọn `JOINED` khi các lớp con khác nhau nhiều và cần ràng buộc chặt ở DB.

`TABLE_PER_CLASS` ít dùng: mỗi bảng con chứa đủ cột, lấy mọi `Payment` phải `UNION ALL`.

## 3. `@MappedSuperclass` không tạo bảng cho lớp cha

`BaseEntity` có `id` và `createdAt`, `Order` và `Product` kế thừa nó. DB chỉ có bảng `orders` và `products`, mỗi bảng tự có hai cột đó. `BaseEntity` không phải entity nên không query chung qua nó được. Cách này hợp khi chỉ cần dùng lại field.

## Câu hỏi nối tiếp

- **Query đa hình là gì?** `select p from Payment p` trả về mọi lớp con.
- **Có cách nào ngoài kế thừa?** Composition, hoặc một bảng có cột JSON cho thuộc tính riêng từng loại.
- **Bẫy:** Đặt `@MappedSuperclass` cho `Payment` rồi mới cần quan hệ `@ManyToOne Payment` thì không map được, vì lớp cha không có bảng để trỏ tới.
