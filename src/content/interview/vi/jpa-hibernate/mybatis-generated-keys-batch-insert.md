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

Bật `useGeneratedKeys` và `keyProperty`, MyBatis gán id mới vào object vừa insert. Nhiều dòng thì dùng `ExecutorType.BATCH` chia lô, hoặc `<foreach>` với lô nhỏ.

| Cách | 10.000 dòng | Giới hạn |
| --- | --- | --- |
| Gọi `insert` từng dòng | 10.000 lần gửi DB | chậm |
| `<foreach>` một câu | 1 câu rất dài | vượt giới hạn tham số |
| `ExecutorType.BATCH`, lô 1.000 | 10 lần gửi | cần flush, khó lấy id |

**3 ý phải nói:**

1. Id mới nằm trong field của object vừa insert.
2. BATCH gom câu, gửi theo lô.
3. Luôn chia lô 500 tới 1.000 dòng.

## 1. Lấy id mới bằng `useGeneratedKeys`

Lưu xong user, việc kế tiếp thường là ghi hồ sơ trỏ về id của user đó, mà id lại do DB sinh:

```java
@Insert("INSERT INTO users(name) VALUES (#{name})")
@Options(useGeneratedKeys = true, keyProperty = "id")
int insert(User u);   // trả 1; u.getId() = 42
```

Số 1 là số dòng đã ghi, còn id 42 đọc từ `u.getId()`, không cần `SELECT` thêm. Oracle dùng sequence thì viết `<selectKey>` đọc sequence trước khi insert.

## 2. `<foreach>` quá nhiều dòng vượt giới hạn tham số

PostgreSQL nhận tối đa 65.535 tham số mỗi câu. Bảng có 3 cột thì 50.000 dòng cần 150.000 tham số, câu lệnh bị từ chối. MySQL thì vướng kích thước gói tin (`max_allowed_packet`).

Lô 1.000 dòng chỉ còn 3.000 tham số. Nhiều hơn vài nghìn dòng thì nên dùng BATCH, câu SQL luôn ngắn.

## 3. `ExecutorType.BATCH` chỉ gửi SQL khi flush

`insert` ở chế độ BATCH mới chỉ xếp hàng. Câu lệnh đi khi có `flushStatements()` hoặc commit, nên lỗi trùng khoá cũng hiện ra ở đó, xa dòng code gây lỗi.

MySQL cần `rewriteBatchedStatements=true` trên URL, thiếu nó driver vẫn gửi từng câu. Trong Spring, khai một `SqlSessionTemplate` kiểu BATCH; tự mở `openSession(BATCH)` mà quên flush là mất các câu còn xếp hàng.

## Câu hỏi nối tiếp

- **Lấy id khi insert bằng `<foreach>`?** MySQL và PostgreSQL trả được nhiều id; kiểm với driver đang dùng.
- **Lô lỗi giữa chừng?** Rollback cả transaction rồi chạy lại.
- **Bẫy:** Viết `long id = mapper.insert(u)` vẫn biên dịch được, và mọi hồ sơ sau đó đều trỏ về user số 1.
