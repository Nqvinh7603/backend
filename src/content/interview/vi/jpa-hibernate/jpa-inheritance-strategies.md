---
title: "JPA có những chiến lược kế thừa nào? @MappedSuperclass khác gì?"
level: mid
access: free
order: 90
tags: [inheritance, mapping]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby]
---

## Trả lời ngắn

JPA có ba chiến lược `@Inheritance`: `SINGLE_TABLE` (mọi lớp con chung một bảng, có cột discriminator), `JOINED` (mỗi lớp một bảng, nối bằng khoá chính) và `TABLE_PER_CLASS` (mỗi lớp cụ thể một bảng đầy đủ cột). `@MappedSuperclass` không phải kế thừa entity: nó chỉ chia sẻ field (id, `createdAt`, `version`) cho các entity con, không có bảng riêng và không query đa hình được.

## Giải thích sâu

| Chiến lược | Ưu | Nhược |
|---|---|---|
| `SINGLE_TABLE` (mặc định) | Nhanh nhất, không join, query đa hình rẻ | Cột của lớp con phải nullable, bảng rộng |
| `JOINED` | Chuẩn hoá, giữ được `NOT NULL` | Mỗi lần đọc phải join; query đa hình join mọi bảng con |
| `TABLE_PER_CLASS` | Mỗi bảng độc lập | Query đa hình dùng `UNION ALL`, không dùng được `IDENTITY` |

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }
@Entity @DiscriminatorValue("CARD") class CardPayment extends Payment { String last4; }
```

Chọn thế nào:

- Ít lớp con, khác nhau vài cột, hay query chung ("mọi payment của đơn") → `SINGLE_TABLE`.
- Lớp con khác nhau nhiều cột, cần ràng buộc chặt → `JOINED`.
- Chỉ cần tái dùng field audit, không cần query "tất cả" → `@MappedSuperclass`.
- `TABLE_PER_CLASS` hiếm khi là lựa chọn tốt.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: nhiều khi composition tốt hơn kế thừa; một bảng có cột JSON cho phần thuộc tính riêng của từng loại cũng là phương án.
- Hỏi tiếp: query đa hình là gì? `select p from Payment p` trả về mọi lớp con.
- **Hiểu lầm thường gặp:** `@MappedSuperclass` là một chiến lược của `@Inheritance`. Nó chỉ là kế thừa ở mức Java, không có quan hệ ở DB.
