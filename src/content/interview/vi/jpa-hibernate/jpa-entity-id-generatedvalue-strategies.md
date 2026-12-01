---
title: "@Entity, @Id, @GeneratedValue dùng để làm gì? Chọn IDENTITY, SEQUENCE, UUID hay AUTO?"
level: junior
access: free
order: 120
subtopic: setup-mapping
tags: [entity, primary-key, id-generation]
posts: [orm-va-jpa, jpa-quan-he-va-persistence-context]
related: [jpa-batch-insert-identity-generation, uuid-vs-auto-increment-primary-key, jpa-entity-equals-hashcode]
quiz:
  question: "App Hibernate 6 trên MySQL để `@GeneratedValue` mặc định (`AUTO`). Id được sinh thế nào?"
  options:
    - "Bằng `AUTO_INCREMENT`, giống hệt `IDENTITY`"
    - "Bằng UUID sinh ở phía Java"
    - "Bằng bảng `*_seq` giả lập sequence, chậm và dễ tranh chấp"
    - "Bằng sequence gốc của MySQL"
  answer: 2
  why: "MySQL không có sequence nên khi để `AUTO`, Hibernate 6 giả lập bằng bảng `*_seq`. Muốn dùng `AUTO_INCREMENT` thì phải ghi rõ `IDENTITY`."
---

## Trả lời ngắn

**`@Entity`** map class sang một bảng, **`@Id`** là khoá chính, **`@GeneratedValue`** chọn cách sinh id: **`IDENTITY`**, **`SEQUENCE`**, **`UUID`** hoặc **`AUTO`**. Thực tế: MySQL dùng `IDENTITY`, PostgreSQL dùng `SEQUENCE`, **đừng để `AUTO`** trên MySQL.

```mermaid
flowchart TD
  D{"Id sinh ở đâu?"} -->|"MySQL"| I["IDENTITY<br/>AUTO_INCREMENT"]
  D -->|"PostgreSQL, Oracle"| S["SEQUENCE<br/>allocationSize = 50"]
  D -->|"ứng dụng, phân tán"| U["UUID"]
  I --> N["INSERT ngay<br/>mất batch insert"]
  S --> B["giữ được batch insert"]
```

**3 ý phải nói:**

1. **`IDENTITY`** đơn giản nhưng phải INSERT ngay để biết id, nên **tắt JDBC batch insert**.
2. **`SEQUENCE` + `allocationSize`** nhanh nhất cho PostgreSQL/Oracle: một lần gọi DB lấy 50 id.
3. **Không `AUTO` trên MySQL**: Hibernate 6 giả lập sequence bằng **bảng** `*_seq`, chậm và dễ tranh chấp.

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

## Câu hỏi nối tiếp

- **Id kiểu `Long` hay `long`?** `Long`: `null` nghĩa là entity mới, Spring Data dựa vào đó chọn `persist` hay `merge`.
- **Tự gán id (như UUID sinh sẵn) thì `save()` có gì lạ?** Spring Data thấy id khác null nên gọi `merge`, sinh thêm một SELECT; implement `Persistable` hoặc dùng field `@Version`.
- **Id có nên lộ ra URL?** Id tăng dần cho phép đoán và đếm bản ghi; vẫn phải kiểm quyền, có thể thêm mã công khai riêng.
- **Bẫy:** "Id sinh bởi DB thì luôn liên tục." Rollback, restart và cache sequence đều tạo lỗ hổng.
