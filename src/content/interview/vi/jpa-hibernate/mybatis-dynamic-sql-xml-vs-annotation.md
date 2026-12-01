---
title: "Viết SQL MyBatis bằng annotation hay XML? Dynamic SQL với <if>, <foreach>, <choose>, <sql> và #{} khác ${} thế nào?"
level: junior
access: free
order: 610
subtopic: mybatis
tags: [mybatis, dynamic-sql, sql-injection]
posts: [orm-va-jpa]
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
---

## Trả lời ngắn

**Annotation** (`@Select`) hợp với câu ngắn, cố định; cần **dynamic SQL** hay `resultMap` lồng nhau thì dùng **XML** với `<where>`, `<if>`, `<foreach>`, `<choose>`, `<sql>`. Quan trọng nhất: **`#{}` bind tham số an toàn**, **`${}` chèn chuỗi thẳng** và dễ bị SQL injection.

```mermaid
flowchart TD
  Q{"Câu SQL thế nào?"} -->|"ngắn, cố định"| A["annotation @Select"]
  Q -->|"điều kiện tuỳ chọn, IN"| X["XML dynamic SQL"]
  X --> V{"Đưa gì vào SQL?"}
  V -->|"giá trị"| S["bind tham số<br/>an toàn"]
  V -->|"tên cột, tên bảng"| U["chèn chuỗi<br/>chỉ qua whitelist"]
```

**3 ý phải nói:**

1. **`<where>` + `<if>`** cho điều kiện tuỳ chọn, **`<foreach>`** cho `IN` và insert nhiều dòng, `<sql>` + `<include>` để tái dùng.
2. **`<choose>`** chọn **đúng một nhánh** đầu tiên khớp; nhiều `<if>` thì mọi nhánh đúng đều vào.
3. **Luôn `#{}`**; `${}` chỉ cho tên cột đã qua **whitelist**, MyBatis không tự chống injection với `${}`.

## 1. Tìm kiếm với điều kiện tuỳ chọn viết thế nào?

```xml
<select id="search" resultType="User">
  SELECT <include refid="userColumns"/> FROM users
  <where>                                    <!-- tự bỏ AND thừa đầu tiên -->
    <if test="name != null">AND name LIKE CONCAT('%', #{name}, '%')</if>
    <if test="status != null">AND status = #{status}</if>
  </where>
</select>
<sql id="userColumns">id, name, email, status, created_at</sql>
```

Viết dynamic SQL trong annotation phải bọc `<script>` trong chuỗi Java: khó đọc, dễ sai.

## 2. `<foreach>` dùng cho gì?

```xml
WHERE id IN
<foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
```

Cũng dùng cho `INSERT ... VALUES (...), (...)` nhiều dòng trong một câu. Chia lô vài trăm đến vài nghìn dòng: driver và DB đều giới hạn số tham số và kích thước một câu. Danh sách rỗng sinh `IN ()` là lỗi cú pháp, phải kiểm trước.

## 3. `<choose>` khác nhiều `<if>` ở đâu?

| Thẻ | Số nhánh được chọn | Ví dụ |
|---|---|---|
| Nhiều `<if>` | Mọi nhánh đúng | Lọc theo tên **và** trạng thái |
| `<choose>/<when>/<otherwise>` | Đúng một nhánh đầu tiên khớp | Tìm theo email, **hoặc** điện thoại, **hoặc** mặc định ACTIVE |

## 4. `#{}` khác `${}` thế nào?

| | `#{name}` | `${name}` |
|---|---|---|
| Cách hoạt động | Dấu `?` của `PreparedStatement` | Chèn nguyên chuỗi vào SQL |
| SQL injection | An toàn | Có |
| Dùng khi | Mọi giá trị | Tên cột, tên bảng không bind được |

Sort động là chỗ hay dùng `${}`. Đừng chèn thẳng từ request; ánh xạ qua **whitelist** bằng `<choose>`:

```xml
ORDER BY <choose>
  <when test="sort == 'name'">name</when>
  <otherwise>id</otherwise>
</choose>
```

## Câu hỏi nối tiếp

- **Update chỉ các field khác null?** Dùng `<set>` + `<if>`: tự bỏ dấu phẩy thừa.
- **Insert hàng chục nghìn dòng nhanh nhất?** `ExecutorType.BATCH` (JDBC batch) thường ổn định hơn một câu `<foreach>` khổng lồ; với MySQL bật `rewriteBatchedStatements=true`.
- **Annotation và XML cho cùng một mapper được không?** Được, miễn mỗi method chỉ khai báo ở một nơi.
- **Bẫy:** "MyBatis tự chống SQL injection." Chỉ với `#{}`; `${}` là nối chuỗi.
