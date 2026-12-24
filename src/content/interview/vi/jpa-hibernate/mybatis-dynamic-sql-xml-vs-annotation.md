---
title: "Viết SQL MyBatis bằng annotation hay XML? Dynamic SQL với <if>, <foreach>, <choose>, <sql> và #{} khác ${} thế nào?"
level: junior
access: pro
order: 620
subtopic: mybatis
tags: [mybatis, dynamic-sql, sql-injection]
posts: [mybatis-co-ban-spring-boot, mybatis-nang-cao-dynamic-sql-cache-batch]
related: [jpa-vs-hibernate-vs-jdbc-mybatis, mybatis-resulttype-vs-resultmap, sql-injection-prevention-java]
quiz:
  question: "Mapper MyBatis có `ORDER BY ${sortColumn}`, với `sortColumn` lấy thẳng từ query string. Vấn đề là gì?"
  options:
    - "Không sao: MyBatis tự escape `${}` giống `#{}`"
    - "Lỗi vì `${}` không dùng được trong `ORDER BY`"
    - "Chỉ chậm hơn vì không tận dụng được cache prepared statement"
    - "SQL injection: `${}` chèn chuỗi thẳng, phải whitelist tên cột"
  answer: 3
  why: "`${}` chèn nguyên chuỗi vào SQL và MyBatis không escape. Tên cột không bind bằng `#{}` được nên phải so với whitelist trước khi chèn."
  wrong:
    - "Chỉ `#{}` mới bind tham số an toàn qua prepared statement. `${}` thay nguyên văn chuỗi vào SQL, không escape gì."
    - "`${}` dùng được trong `ORDER BY`, và đó là chỗ hay dùng nhất vì tên cột không bind bằng `#{}` được."
    - "Tốc độ là chuyện nhỏ; vấn đề lớn là chuỗi người dùng gửi được chạy như một phần của câu SQL."
---

## Trả lời ngắn

**Annotation** hợp câu ngắn, cố định; **SQL động** thì dùng **XML** (`<where>`, `<if>`, `<foreach>`). **`#{}` truyền tham số an toàn**, **`${}` chèn chuỗi thẳng**, dễ bị SQL injection.

```mermaid
flowchart TD
  Q{"Câu SQL thế nào?"} -->|"ngắn, cố định"| A["annotation @Select"]
  Q -->|"điều kiện tuỳ chọn"| X["XML: where, if, foreach"]
  X --> V{"Chèn gì vào SQL?"}
  V -->|"giá trị"| S["bind tham số: an toàn"]
  V -->|"tên cột"| U["chèn chuỗi: chỉ qua whitelist"]
```

**3 ý phải nói:**

1. Mọi giá trị đều dùng `#{}`.
2. `${}` chỉ cho tên cột đã kiểm qua whitelist.
3. `<choose>` chọn đúng một nhánh, nhiều `<if>` thì chọn mọi nhánh đúng.

## 1. Tìm kiếm với điều kiện tuỳ chọn viết thế nào?

Giống điền phiếu tìm kiếm: ô nào người dùng điền mới thêm điều kiện đó.

```xml
<where>   <!-- tự bỏ AND thừa -->
  <if test="name != null">AND name LIKE CONCAT('%', #{name}, '%')</if>
  <if test="status != null">AND status = #{status}</if>
</where>
```

`<foreach>` dựng `IN (...)`; danh sách rỗng thì sau `IN` không có gì, lỗi cú pháp, phải kiểm trước.

## 2. `#{}` khác `${}` thế nào?

| | `#{name}` | `${name}` |
|---|---|---|
| Cách làm | dấu `?` của `PreparedStatement` | chèn nguyên chuỗi |
| SQL injection | an toàn | có thể bị |
| Dùng cho | mọi giá trị | tên cột, tên bảng |

## 3. Sort động viết an toàn thế nào?

Đừng chèn tên cột thẳng từ request; ánh xạ qua whitelist:

```xml
ORDER BY <choose>
  <when test="sort == 'name'">name</when>
  <otherwise>id</otherwise>
</choose>
```

## Câu hỏi nối tiếp

- **Update chỉ field khác null?** Dùng `<set>` + `<if>`, tự bỏ dấu phẩy thừa.
- **Insert hàng chục nghìn dòng?** Dùng `ExecutorType.BATCH`, chia lô vài trăm đến vài nghìn dòng.
- **Bẫy:** "MyBatis tự chống SQL injection." Chỉ với `#{}`; `${}` là nối chuỗi.
