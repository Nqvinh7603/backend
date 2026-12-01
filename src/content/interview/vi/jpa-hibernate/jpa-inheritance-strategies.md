---
title: "JPA có những chiến lược kế thừa nào? @MappedSuperclass khác gì?"
level: mid
access: free
order: 340
subtopic: relationships
tags: [inheritance, mapping]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby]
quiz:
  question: "`BaseEntity` (id, createdAt) đánh `@MappedSuperclass`, `Order` và `Product` kế thừa nó. Schema DB trông thế nào?"
  options:
    - "Một bảng `base_entity` chung, có cột discriminator"
    - "Bảng `base_entity` và hai bảng con nối bằng khoá chính"
    - "Hai bảng con và một view `base_entity` gộp chúng lại"
    - "Chỉ `orders` và `products`, mỗi bảng tự có cột id, created_at"
  answer: 3
  why: "`@MappedSuperclass` chỉ là kế thừa ở mức Java: field được chép vào bảng của từng lớp con, không có bảng cha. Bảng chung có discriminator là `SINGLE_TABLE`, nối khoá chính là `JOINED`."
---

## Trả lời ngắn

JPA có ba chiến lược **`@Inheritance`**: **`SINGLE_TABLE`** (chung một bảng, có cột discriminator), **`JOINED`** (mỗi lớp một bảng, nối bằng khoá chính), **`TABLE_PER_CLASS`** (mỗi lớp cụ thể một bảng đủ cột). **`@MappedSuperclass`** chỉ chia sẻ field, không có bảng riêng, không query đa hình được.

```mermaid
flowchart TD
  Q{"Cần query đa hình?"} -->|"không, chỉ tái dùng field"| MS["@MappedSuperclass"]
  Q -->|"có"| D{"Lớp con khác nhau nhiều?"}
  D -->|"ít, vài cột"| S["SINGLE_TABLE"]
  D -->|"nhiều, cần NOT NULL"| J["JOINED"]
```

**3 ý phải nói:**

1. **`SINGLE_TABLE`** (mặc định): nhanh nhất, không join, nhưng cột lớp con phải **nullable**.
2. **`JOINED`**: chuẩn hoá, giữ được `NOT NULL`, nhưng đọc phải **join**; `TABLE_PER_CLASS` dùng `UNION ALL`, hiếm dùng.
3. **`@MappedSuperclass`** không phải chiến lược `@Inheritance`: chỉ là kế thừa ở mức Java, **không có quan hệ ở DB**.

## 1. Ba chiến lược so với nhau thế nào?

| Chiến lược | Ưu | Nhược |
|---|---|---|
| `SINGLE_TABLE` (mặc định) | Nhanh nhất, không join, query đa hình rẻ | Cột lớp con phải nullable, bảng rộng |
| `JOINED` | Chuẩn hoá, giữ được `NOT NULL` | Đọc phải join; query đa hình join mọi bảng con |
| `TABLE_PER_CLASS` | Mỗi bảng độc lập | Query đa hình dùng `UNION ALL`, không dùng được `IDENTITY` |

## 2. SINGLE_TABLE viết thế nào?

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }

@Entity @DiscriminatorValue("CARD")
class CardPayment extends Payment { String last4; }   // dòng có type = 'CARD'
```

## 3. Chọn cái nào?

- **Ít lớp con**, khác nhau vài cột, hay query chung ("mọi payment của đơn") → `SINGLE_TABLE`.
- **Lớp con khác nhau nhiều**, cần ràng buộc chặt → `JOINED`.
- **Chỉ tái dùng field audit**, không cần query "tất cả" → `@MappedSuperclass`.
- `TABLE_PER_CLASS` hiếm khi là lựa chọn tốt.

## Câu hỏi nối tiếp

- **Query đa hình là gì?** `select p from Payment p` trả về mọi lớp con.
- **Có phương án ngoài kế thừa?** Composition thường tốt hơn; hoặc một bảng có cột JSON cho thuộc tính riêng của từng loại.
- **Vì sao TABLE_PER_CLASS không dùng được IDENTITY?** Id phải duy nhất trên mọi bảng con, mà mỗi bảng có auto increment riêng.
- **Bẫy:** "`@MappedSuperclass` là một chiến lược của `@Inheritance`." Nó chỉ là kế thừa ở mức Java, không có quan hệ ở DB.
