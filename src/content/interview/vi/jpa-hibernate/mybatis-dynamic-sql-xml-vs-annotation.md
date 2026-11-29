---
title: "Viết SQL MyBatis bằng annotation hay XML? Dynamic SQL với <if>, <foreach>, <choose>, <sql> và #{} khác ${} thế nào?"
level: junior
access: free
order: 510
subtopic: mybatis
tags: [mybatis, dynamic-sql, sql-injection]
posts: [orm-va-jpa]
related: [jpa-vs-hibernate-vs-jdbc-mybatis, mybatis-resulttype-vs-resultmap, sql-injection-prevention-java]
---

## Trả lời ngắn

**Annotation** (`@Select`, `@Insert`) hợp với câu ngắn, cố định. Cần **dynamic SQL** (điều kiện tuỳ chọn, danh sách, nhánh) hay `resultMap` lồng nhau thì dùng **XML**. Các thẻ hay dùng: `<where>` + `<if>` cho điều kiện tuỳ chọn, `<foreach>` cho `IN (...)` và insert nhiều dòng, `<choose>` cho if/else, `<sql>` + `<include>` để tái dùng đoạn SQL. Quan trọng nhất: **`#{}` bind tham số an toàn**, **`${}` chèn chuỗi thẳng vào SQL** và dễ bị SQL injection.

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

## Tóm tắt

- Câu ngắn cố định: annotation; dynamic SQL, `resultMap`: XML.
- `<where>` + `<if>` cho điều kiện tuỳ chọn; `<foreach>` cho `IN` và insert nhiều dòng.
- `<choose>` chọn đúng một nhánh; `<sql>` tái dùng đoạn SQL.
- Luôn `#{}`; `${}` chỉ cho tên cột đã qua whitelist.

## Câu hỏi nối tiếp

- **Update chỉ các field khác null?** Dùng `<set>` + `<if>`: tự bỏ dấu phẩy thừa.
- **Insert hàng chục nghìn dòng nhanh nhất?** `ExecutorType.BATCH` (JDBC batch) thường ổn định hơn một câu `<foreach>` khổng lồ; với MySQL bật `rewriteBatchedStatements=true`.
- **Annotation và XML cho cùng một mapper được không?** Được, miễn mỗi method chỉ khai báo ở một nơi.
- **Bẫy:** "MyBatis tự chống SQL injection." Chỉ với `#{}`; `${}` là nối chuỗi.
