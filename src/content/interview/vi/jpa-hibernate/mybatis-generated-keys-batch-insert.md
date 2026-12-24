---
title: "Insert trong MyBatis lấy id tự sinh thế nào? Insert 10.000 dòng thì dùng ExecutorType.BATCH hay foreach?"
level: mid
access: pro
order: 650
subtopic: mybatis
tags: [mybatis, insert, batch-insert, generated-keys]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [jpa-batch-insert-identity-generation, mybatis-dynamic-sql-xml-vs-annotation]
quiz:
  question: "Mapper có `@Options(useGeneratedKeys = true, keyProperty = \"id\")` trên `int insert(User u)`. Sau khi gọi, id mới nằm ở đâu?"
  options:
    - "Trong giá trị trả về của method `insert`"
    - "Trong field `id` của chính object `u` vừa truyền vào"
    - "Phải gọi thêm `SELECT LAST_INSERT_ID()` mới có"
    - "Trong một bean `KeyHolder` mà Spring tự inject"
  answer: 1
  why: "MyBatis đọc khoá DB sinh ra rồi gán vào field theo `keyProperty`. Giá trị trả về vẫn là số dòng bị ảnh hưởng, thường là 1."
  wrong:
    - "Giá trị trả về của `insert` là số dòng bị ảnh hưởng, thường là 1, không phải id."
    - "`useGeneratedKeys` đã lấy khoá qua JDBC ngay trong lệnh insert, không cần thêm câu SELECT nào."
    - "`KeyHolder` là cách của `JdbcTemplate`, và cũng phải tự tạo rồi truyền vào. MyBatis không dùng nó."
---

## Trả lời ngắn

Bật **`useGeneratedKeys`** + **`keyProperty`**: MyBatis gán id mới vào object vừa insert. Insert nhiều dòng thì dùng **`ExecutorType.BATCH`** chia lô, hoặc `<foreach>` nhiều VALUES với lô nhỏ.

| Cách | 10.000 dòng | Giới hạn |
| --- | --- | --- |
| Gọi `insert` từng dòng | 10.000 lần gửi DB | chậm |
| `<foreach>` một câu | 1 câu rất dài | vượt giới hạn tham số |
| `ExecutorType.BATCH`, lô 1.000 | 10 lần gửi | cần flush, khó lấy id |

**3 ý phải nói:**

1. Id mới nằm trong field của object, không phải giá trị trả về.
2. BATCH gom câu, gửi theo lô.
3. Luôn chia lô 500–1.000 dòng.

## 1. Lấy id tự sinh thế nào?

Giống lấy số thứ tự ở ngân hàng: máy in số, bạn cầm luôn trên tay.

```java
@Insert("INSERT INTO users(name) VALUES (#{name})")
@Options(useGeneratedKeys = true, keyProperty = "id")
int insert(User u);   // trả 1; u.getId() = 42
```

Oracle dùng sequence thì viết `<selectKey>` đọc sequence trước khi insert.

## 2. Vì sao `<foreach>` cả 50.000 dòng lại lỗi?

- PostgreSQL nhận tối đa 65.535 tham số mỗi câu: 50.000 dòng × 3 cột là 150.000.
- MySQL giới hạn kích thước gói tin (`max_allowed_packet`).
- Câu càng dài, DB phân tích càng lâu.

Chia lô 500–1.000 dòng là an toàn cho cả hai cách.

## 3. BATCH có bẫy gì?

- Câu chưa gửi cho tới khi `flushStatements()` hoặc commit, nên lỗi hiện ra muộn.
- MySQL cần `rewriteBatchedStatements=true`, không thì vẫn gửi từng câu.
- Session mở tay bằng `openSession(BATCH)` không được Spring đồng bộ: phải tự `flushStatements()` và đóng, quên là mất câu chưa gửi; dùng `SqlSessionTemplate` có BATCH.

## Câu hỏi nối tiếp

- **Lấy id khi insert bằng `<foreach>`?** MySQL và PostgreSQL trả được nhiều id; kiểm với driver của bạn.
- **Lô lỗi giữa chừng?** Rollback cả transaction rồi chạy lại, hoặc ghi lô lỗi ra bảng riêng.
- **Bẫy:** "Giá trị trả về của `insert` là id mới." Đó là số dòng bị ảnh hưởng.
