---
title: "@Entity, @Id, @GeneratedValue dùng để làm gì? Chọn IDENTITY, SEQUENCE, UUID hay AUTO?"
level: junior
access: free
order: 120
subtopic: setup-mapping
tags: [entity, primary-key, id-generation]
posts: [orm-va-jpa, jpa-quan-he-va-persistence-context]
related: [jpa-batch-insert-identity-generation, uuid-vs-auto-increment-primary-key, jpa-entity-equals-hashcode]
---

## Trả lời ngắn

**`@Entity`** đánh dấu class được map sang một bảng (đổi tên bảng bằng `@Table`). **`@Id`** chỉ field là khoá chính. **`@GeneratedValue`** nói id được sinh thế nào: **`IDENTITY`** (cột tự tăng của DB), **`SEQUENCE`** (sequence của DB), **`UUID`**, hoặc **`AUTO`** (để Hibernate chọn). Thực tế: MySQL dùng `IDENTITY`, PostgreSQL dùng `SEQUENCE`, và **đừng để `AUTO`** trên MySQL.

## 1. Entity tối thiểu trông thế nào?

```java
@Entity
@Table(name = "users")
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "users_seq")
    @SequenceGenerator(name = "users_seq", sequenceName = "users_id_seq", allocationSize = 50)
    private Long id;
    private String email;
    protected User() {}                 // Hibernate cần constructor không tham số
}
```

## 2. Các strategy khác nhau thế nào?

| Strategy | Sinh id ở đâu | Hợp với | Lưu ý |
|---|---|---|---|
| `IDENTITY` | DB, lúc INSERT | MySQL `AUTO_INCREMENT`, PostgreSQL `GENERATED AS IDENTITY` | Phải INSERT ngay để biết id, **mất JDBC batch insert** |
| `SEQUENCE` | Sequence của DB, trước INSERT | PostgreSQL, Oracle | `allocationSize = 50`: một lần gọi DB lấy 50 id |
| `UUID` | Ứng dụng | Id sinh phân tán, không lộ số lượng | 16 byte; UUID ngẫu nhiên làm index phân mảnh |
| `AUTO` | Hibernate tự chọn | Thử nghiệm | Số thì chọn SEQUENCE; MySQL không có sequence nên giả lập bằng **bảng** |

## 3. Vì sao không để `AUTO` trên MySQL?

Từ Hibernate 6, `AUTO` với id kiểu số nghĩa là sequence. MySQL không có sequence, nên Hibernate tạo bảng `users_seq` và mỗi lần lấy id phải đọc và cập nhật bảng đó **trong transaction riêng**, có khoá. Chậm hơn và dễ tranh chấp hơn `AUTO_INCREMENT`. Ghi rõ `IDENTITY`.

## 4. `allocationSize` có bẫy gì?

- **Phải khớp `INCREMENT BY`** của sequence trong DB. JPA mặc định 50; sequence tạo tay thường tăng 1, lệch nhau dễ sinh **id trùng** hoặc lỗi lúc khởi động khi bật validate schema.
- **Id có lỗ hổng** (1, 2, 51, 52…) sau restart: bình thường, đừng dùng id làm số thứ tự liên tục.

## Tóm tắt

- `@Entity` map class vào bảng, `@Id` là khoá chính.
- `IDENTITY` đơn giản nhưng tắt batch insert.
- `SEQUENCE` + `allocationSize` nhanh nhất cho PostgreSQL/Oracle.
- Không dùng `AUTO` trên MySQL.

## Câu hỏi nối tiếp

- **Id kiểu `Long` hay `long`?** `Long`: `null` nghĩa là entity mới, Spring Data dựa vào đó chọn `persist` hay `merge`.
- **Tự gán id (như UUID sinh sẵn) thì `save()` có gì lạ?** Spring Data thấy id khác null nên gọi `merge`, sinh thêm một SELECT; implement `Persistable` hoặc dùng field `@Version`.
- **Id có nên lộ ra URL?** Id tăng dần cho phép đoán và đếm bản ghi; vẫn phải kiểm quyền, có thể thêm mã công khai riêng.
- **Bẫy:** "Id sinh bởi DB thì luôn liên tục." Rollback, restart và cache sequence đều tạo lỗ hổng.
