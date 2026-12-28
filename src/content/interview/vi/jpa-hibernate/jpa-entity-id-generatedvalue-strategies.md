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

`@Entity` map class sang bảng, `@Id` là primary key, `@GeneratedValue` chọn cách sinh id. MySQL dùng `IDENTITY`, PostgreSQL dùng `SEQUENCE`.

```mermaid
flowchart TD
  D{"Database nào?"} -->|"MySQL"| I["IDENTITY<br/>AUTO_INCREMENT"]
  D -->|"PostgreSQL, Oracle"| S["SEQUENCE<br/>allocationSize = 50"]
  D -->|"sinh ở app"| U["UUID"]
```

**3 ý phải nói:**

1. `IDENTITY` đơn giản nhưng làm mất batch insert.
2. `SEQUENCE` mặc định lấy sẵn 50 id một lần.
3. `AUTO` trên MySQL giả lập sequence bằng bảng, chậm.

## 1. `SEQUENCE` lấy id trước khi `INSERT`

Trên PostgreSQL, bạn tạo `User` với `id` là `null` rồi gọi `persist`. Hibernate hỏi sequence lấy số, gán vào `id`, và để tới lúc flush mới gửi `INSERT`.

```java
@Entity @Table(name = "users")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)
    private Long id;
    private String email;
    protected User() {}   // Hibernate cần constructor không tham số
}
```

Vì mỗi lần hỏi được 50 id, lưu 1.000 user chỉ tốn khoảng 20 lần hỏi, và các câu `INSERT` gom thành batch được.

## 2. So sánh `IDENTITY`, `SEQUENCE`, `UUID` và `AUTO`

| Cách | Sinh ở đâu | Lưu ý |
|---|---|---|
| `IDENTITY` | DB, lúc INSERT | phải INSERT ngay để biết id, mất batch |
| `SEQUENCE` | sequence của DB, trước INSERT | `allocationSize` phải khớp `INCREMENT BY` |
| `UUID` | ứng dụng | 16 byte; UUID ngẫu nhiên làm index phân mảnh |
| `AUTO` | Hibernate tự chọn | id số trên MySQL dùng bảng `*_seq` |

Dòng `AUTO` hay làm người ta bất ngờ. MySQL không có sequence, nên Hibernate 6 trở lên tạo một bảng đếm và mọi lượt xin id phải tranh nhau một dòng. Ghi rõ `IDENTITY` để dùng `AUTO_INCREMENT`.

## 3. Vì sao id từ sequence bị nhảy số

App lấy sẵn 50 id, mới dùng 2 mà restart thì 48 số còn lại bỏ luôn. Transaction rollback cũng làm mất số đã lấy. Chuyện này vô hại, vì id chỉ cần không trùng.

## Câu hỏi nối tiếp

- **Id kiểu `Long` hay `long`?** `Long`: `null` nghĩa là entity mới, Spring Data dựa vào đó chọn `persist` hay `merge`.
- **Có nên lộ id trên URL?** Id tăng dần cho người ngoài đoán và đếm bản ghi; dùng kiểu nào vẫn phải kiểm quyền.
- **Bẫy:** Lấy id làm số hoá đơn. Kế toán cần số liên tục, còn id thì sớm muộn cũng hổng; số hoá đơn phải có bộ đếm riêng.
