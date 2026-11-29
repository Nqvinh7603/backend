---
title: "JPA có những chiến lược kế thừa nào? @MappedSuperclass khác gì?"
level: mid
access: free
order: 340
subtopic: relationships
tags: [inheritance, mapping]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby]
---

## Trả lời ngắn

JPA có ba chiến lược **`@Inheritance`**: **`SINGLE_TABLE`** (mọi lớp con chung một bảng, có cột discriminator phân loại), **`JOINED`** (mỗi lớp một bảng, nối bằng khoá chính) và **`TABLE_PER_CLASS`** (mỗi lớp cụ thể một bảng đủ cột). **`@MappedSuperclass`** không phải kế thừa entity: nó chỉ chia sẻ field (id, `createdAt`, `version`), không có bảng riêng, không query đa hình được.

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

## Tóm tắt

- SINGLE_TABLE: một bảng, nhanh, cột nullable.
- JOINED: chuẩn hoá, tốn join.
- TABLE_PER_CLASS: UNION ALL, hiếm dùng.
- `@MappedSuperclass`: chia sẻ field, không phải kế thừa ở DB.

## Câu hỏi nối tiếp

- **Query đa hình là gì?** `select p from Payment p` trả về mọi lớp con.
- **Có phương án ngoài kế thừa?** Composition thường tốt hơn; hoặc một bảng có cột JSON cho thuộc tính riêng của từng loại.
- **Vì sao TABLE_PER_CLASS không dùng được IDENTITY?** Id phải duy nhất trên mọi bảng con, mà mỗi bảng có auto increment riêng.
- **Bẫy:** "`@MappedSuperclass` là một chiến lược của `@Inheritance`." Nó chỉ là kế thừa ở mức Java, không có quan hệ ở DB.
