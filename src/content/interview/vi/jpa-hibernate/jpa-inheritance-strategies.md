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

Ba cách lưu kế thừa: **`SINGLE_TABLE`** (chung bảng), **`JOINED`** (mỗi lớp một bảng, join theo primary key), **`TABLE_PER_CLASS`**. **`@MappedSuperclass`** chỉ chia sẻ field.

```mermaid
flowchart TD
  Q{"Cần query mọi loại cùng lúc?"} -->|"không, chỉ dùng chung field"| MS["@MappedSuperclass"]
  Q -->|"có"| D{"Lớp con khác nhau nhiều?"}
  D -->|"ít cột"| S["SINGLE_TABLE"]
  D -->|"nhiều, cần NOT NULL"| J["JOINED"]
```

**3 ý phải nói:**

1. `SINGLE_TABLE` nhanh nhất nhưng cột lớp con phải cho phép null.
2. `JOINED` chặt chẽ hơn nhưng đọc phải join.
3. `@MappedSuperclass` chỉ là kế thừa trong Java.

## 1. Ba cách so với nhau thế nào?

Giống tủ hồ sơ: một ngăn chung cho mọi loại giấy tờ (`SINGLE_TABLE`), hay mỗi loại một ngăn riêng nối bằng mã số (`JOINED`).

| Cách | Ưu | Nhược |
|---|---|---|
| `SINGLE_TABLE` | không join, nhanh | cột lớp con nullable, bảng rộng |
| `JOINED` | giữ được `NOT NULL` | đọc phải join |
| `TABLE_PER_CLASS` | bảng độc lập | query chung dùng `UNION ALL`, hiếm dùng |

## 2. `SINGLE_TABLE` viết thế nào?

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }

@Entity @DiscriminatorValue("CARD")
class CardPayment extends Payment { String last4; }   // dòng có type = 'CARD'
```

## 3. `@MappedSuperclass` dùng khi nào?

Khi chỉ muốn dùng chung field như `id`, `createdAt` cho nhiều entity. Mỗi bảng con tự có các cột đó; không query "tất cả" qua lớp cha được.

## Câu hỏi nối tiếp

- **Query đa hình là gì?** `select p from Payment p` trả về mọi lớp con.
- **Có cách nào ngoài kế thừa?** Composition, hoặc một bảng có cột JSON cho thuộc tính riêng từng loại.
- **Bẫy:** "`@MappedSuperclass` là một chiến lược kế thừa." Nó không tạo quan hệ gì ở database.
