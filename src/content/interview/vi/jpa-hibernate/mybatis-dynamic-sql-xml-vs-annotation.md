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

Câu ngắn, cố định thì dùng annotation; SQL động thì viết XML. `#{}` truyền giá trị an toàn, còn `${}` chèn thẳng chuỗi, dễ bị SQL injection.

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

## 1. Viết điều kiện tuỳ chọn bằng `<where>` và `<if>`

Người dùng chỉ nhập tên thì câu SQL không được nhắc tới `status`. Viết bằng `@Select` thì phải nhét cả thẻ `<script>` vào chuỗi Java, đọc rất mệt, nên chỗ này dùng XML:

```xml
<where>   <!-- tự bỏ AND thừa -->
  <if test="name != null">AND name LIKE CONCAT('%', #{name}, '%')</if>
  <if test="status != null">AND status = #{status}</if>
</where>
```

Bỏ trống cả hai thì `<where>` không sinh ra gì. Đoạn nào nhiều câu dùng chung thì khai bằng `<sql>` rồi chèn lại bằng `<include>`.

`<foreach>` dựng danh sách cho `IN (...)`. Gặp danh sách rỗng nó cũng không sinh ra gì, câu SQL cụt ở chữ `IN` và DB báo lỗi cú pháp, nên kiểm rỗng trước khi gọi mapper.

## 2. `#{}` bind tham số, `${}` chèn thẳng chuỗi

Với `#{name}`, MyBatis đặt dấu `?` vào câu SQL và gửi giá trị riêng qua `PreparedStatement`. Ai gõ `' OR '1'='1` thì DB chỉ đi tìm người có cái tên đó.

Với `${name}`, chuỗi ấy thành một phần của câu lệnh và được chạy. Vậy mà vẫn có lúc cần `${}`, vì dấu `?` không thay được tên cột hay tên bảng.

## 3. Whitelist cột trong `ORDER BY` bằng `<choose>`

Đừng lấy tên cột từ request rồi chèn thẳng. Để request gửi một từ khoá, còn tên cột nằm sẵn trong XML:

```xml
ORDER BY <choose>
  <when test="sort == 'name'">name</when>
  <otherwise>id</otherwise>
</choose>
```

Giá trị lạ rơi vào `<otherwise>`, không chạm được vào SQL.

## Câu hỏi nối tiếp

- **Update chỉ field khác null?** Dùng `<set>` + `<if>`, tự bỏ dấu phẩy thừa.
- **Insert hàng chục nghìn dòng?** Dùng `ExecutorType.BATCH`, chia lô vài trăm đến vài nghìn dòng.
- **Bẫy:** Tin rằng dùng MyBatis là hết lo SQL injection. Chỉ một `ORDER BY ${sort}` lấy từ query string là đủ để lộ dữ liệu.
