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
    - "Bằng bảng `*_seq` giả lập sequence, chậm và dễ contention"
    - "Bằng sequence gốc của MySQL"
  answer: 2
  why: "MySQL không có sequence nên khi để `AUTO`, Hibernate 6 giả lập bằng bảng `*_seq`. Muốn dùng `AUTO_INCREMENT` thì phải ghi rõ `IDENTITY`."
  wrong:
    - "`AUTO` trên MySQL không chọn `AUTO_INCREMENT`; muốn dùng nó phải ghi rõ `IDENTITY`."
    - "`AUTO` chỉ chọn UUID khi field id có kiểu `UUID`. Với id số, nó đi theo kiểu sequence."
    - "MySQL không có sequence, nên Hibernate phải giả lập bằng một bảng."
---

## Trả lời ngắn

**`@Entity`** map class sang một bảng, **`@Id`** là primary key, **`@GeneratedValue`** chọn cách sinh id. MySQL dùng **`IDENTITY`**, PostgreSQL dùng **`SEQUENCE`**; **đừng để `AUTO` trên MySQL**.

```mermaid
flowchart TD
  D{"Database nào?"} -->|"MySQL"| I["IDENTITY<br/>AUTO_INCREMENT"]
  D -->|"PostgreSQL, Oracle"| S["SEQUENCE<br/>allocationSize = 50"]
  D -->|"sinh ở app"| U["UUID"]
```

**3 ý phải nói:**

1. `IDENTITY` đơn giản nhưng làm mất batch insert.
2. `SEQUENCE` lấy sẵn 50 id một lần, nhanh nhất.
3. `AUTO` trên MySQL giả lập sequence bằng bảng, chậm.

## 1. Entity tối thiểu trông thế nào?

Giống phát số thứ tự ở ngân hàng: `@Id` là con số, `@GeneratedValue` là máy phát số.

```java
@Entity @Table(name = "users")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)
    private Long id;
    private String email;
    protected User() {}   // Hibernate cần constructor không tham số
}
```

## 2. Các cách sinh id khác nhau thế nào?

| Cách | Sinh ở đâu | Lưu ý |
|---|---|---|
| `IDENTITY` | DB, lúc INSERT | phải INSERT ngay để biết id, mất batch |
| `SEQUENCE` | sequence của DB, trước INSERT | `allocationSize` phải khớp `INCREMENT BY` |
| `UUID` | ứng dụng | 16 byte; UUID ngẫu nhiên làm index phân mảnh |
| `AUTO` | Hibernate tự chọn | MySQL không có sequence nên dùng bảng `*_seq` |

## 3. Id có lỗ hổng (1, 2, 51…) có sao không?

Không. Restart, rollback và việc lấy sẵn 50 id đều tạo lỗ hổng. Đừng dùng id làm số thứ tự liên tục.

## Câu hỏi nối tiếp

- **Id kiểu `Long` hay `long`?** `Long`: `null` nghĩa là entity mới, Spring Data dựa vào đó chọn `persist` hay `merge`.
- **Có nên lộ id trên URL?** Id tăng dần cho người ngoài đoán và đếm bản ghi; vẫn phải kiểm quyền.
- **Bẫy:** "Id do DB sinh thì luôn liên tục." Rollback và restart đều tạo lỗ hổng.
