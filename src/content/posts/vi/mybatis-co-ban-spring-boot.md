---
title: "MyBatis với Spring Boot: mapper, #{} và ${}, resultMap"
description: "MyBatis là gì và khác JPA ở đâu, mapper interface chạy SQL thế nào, #{} khác ${} và SQL injection, đổ cột vào field bằng camelCase hoặc resultMap, khi nào chọn MyBatis."
date: 2026-12-05
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [mybatis, spring-boot, sql-mapper, sql-injection, resultmap]
---

> Cụm bài **MyBatis**: **1. Mapper, #{} và resultMap** · [2. Dynamic SQL, N+1, cache, batch, phân trang](/posts/mybatis-nang-cao-dynamic-sql-cache-batch)

:::summary
```mermaid
flowchart TB
  C["Service gọi userMapper.findById(7)"] --> P["Proxy do MyBatis tạo"]
  P --> K["Tìm SQL theo namespace + id"]
  K --> S["PreparedStatement: WHERE id = ?"]
  S --> R["Đổ cột vào field"]
  R --> O["Trả về object User"]
```

- **MyBatis** là **SQL mapper**: bạn tự viết SQL, MyBatis gắn tham số và đổ kết quả vào object.
- Chỉ cần interface `@Mapper`. MyBatis tạo **proxy** chạy câu SQL có `namespace` + `id` khớp interface và method.
- `#{}` thành dấu `?` của `PreparedStatement`, an toàn. `${}` dán nguyên chuỗi vào SQL, dễ dính **SQL injection**.
- Cột `created_at` không tự vào field `createdAt`: bật camelCase hoặc viết **resultMap**, nếu không field sẽ `null` im lặng.
- Chọn MyBatis khi SQL phức tạp, schema có sẵn, DBA duyệt từng câu. Chọn JPA khi phần lớn là CRUD.

**Đọc tiếp nếu:** dự án của bạn có file `*Mapper.xml`, hoặc bạn sắp duyệt mapper do AI viết.
:::

## 1. Vấn đề

Dự án ngân hàng có bảng 80 cột, báo cáo JOIN 6 bảng, và DBA duyệt từng câu SQL trước khi lên production. JPA tự sinh SQL nên khó đưa DBA duyệt trước. Viết JDBC tay thì phải đọc `ResultSet` 80 cột bằng tay.

## 2. Ý chính

**MyBatis** đứng giữa JDBC và JPA. Bạn viết SQL. MyBatis lo phần lặp lại: tạo statement, gắn tham số, đọc kết quả thành object. Nó không theo dõi object thay đổi và không tự sinh SQL.

### 2.1 Một câu SQL đi qua những gì?

| Thành phần | Việc nó làm | Ví dụ |
| --- | --- | --- |
| **Mapper interface** | khai báo method Java | `User findById(long id)` |
| **Mapper XML** | chứa SQL; `namespace` là tên đầy đủ của interface | `<select id="findById">` |
| **SqlSession** | session làm việc với DB, chạy từng câu | Spring quản lý qua `SqlSessionTemplate` |
| **resultMap** | luật đổ cột vào field | `user_name` → `userName` |

Tên method phải trùng `id` trong XML. Sai một chữ thì gọi sẽ lỗi `Invalid bound statement (not found)`.

### 2.2 `#{}` và `${}` khác nhau thế nào?

- **`#{status}`**: thành dấu `?`, giá trị gửi riêng. DB không bao giờ coi giá trị là lệnh. Dùng cho mọi giá trị.
- **`${sort}`**: dán nguyên chuỗi vào SQL. `sort = "id; DROP TABLE users"` thành một câu lệnh thứ hai.
- `${}` chỉ dùng cho tên cột hoặc tên bảng, và giá trị phải qua **whitelist** (danh sách cho phép) ở Java.

### 2.3 Chọn MyBatis hay JPA?

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| MyBatis | báo cáo nhiều JOIN, schema có sẵn với tên cột lạ, DBA duyệt SQL | phần lớn là CRUD đơn giản |
| JPA | CRUD trên vài chục bảng, team tự thiết kế schema | cần kiểm soát từng câu SQL và hint của DB |

Hai cái dùng chung được trong một dự án: JPA cho CRUD, MyBatis cho báo cáo.

## 3. Trong Java

Cần `mybatis-spring-boot-starter`. Boot tự tạo `SqlSessionFactory` từ `DataSource` và quét interface có `@Mapper`.

```java
@Mapper
public interface UserMapper {
    @Select("SELECT id, user_name, status FROM users WHERE id = #{id}")
    User findById(long id);                // SQL thật: ... WHERE id = ?

    @Select("SELECT id, user_name FROM users WHERE status = #{status} ORDER BY ${sort}")
    List<User> findByStatus(@Param("status") String status,
                            @Param("sort") String sort); // ${sort}: chỉ nhận giá trị đã whitelist

    @Insert("INSERT INTO users(user_name, status) VALUES (#{userName}, #{status})")
    int insert(User user);                 // trả số dòng bị ảnh hưởng: 1
}

// application.yml: mybatis.configuration.map-underscore-to-camel-case: true
// có dòng này: user_name → userName; không có: userName = null, không báo lỗi
User u = userMapper.findById(7);           // User[id=7, userName=an, status=ACTIVE]
```

SQL dài hoặc có điều kiện thì chuyển sang file XML, cách gọi giữ nguyên. Ngôn ngữ khác: Go có `sqlx`, `sqlc`; Node.js có Knex; cùng ý "viết SQL tay, thư viện đổ kết quả".

## 4. Làm việc với AI

**Giao cho AI:** mapper XML cho CRUD, `resultMap` cho bảng nhiều cột, test `@MybatisTest` chạy với Testcontainers.

**Tự kiểm trong code AI viết:**

- [ ] Không có `${}` nào nhận giá trị từ request: `grep -rn '\${' src/main/resources/mapper`.
- [ ] `namespace` trong XML đúng tên đầy đủ của interface, `id` trùng tên method.
- [ ] Có test đọc lại một dòng và kiểm mọi field khác `null`.
- [ ] `SELECT` liệt kê cột cần dùng, không `SELECT *` trên bảng 80 cột.

## 5. Bài tập

### Bài 1: Sắp xếp "đã an toàn"

AI viết `ORDER BY ${sort} ${dir}` và ghi chú: "an toàn vì `sort` lấy từ dropdown trên UI". Đúng không? Sửa thế nào?

::::deep[Lời giải Bài 1]
Sai. Dropdown chỉ giới hạn trình duyệt; ai cũng gửi được `sort=id;DROP TABLE users` bằng `curl`. Sửa bằng whitelist ở Java:

```java
String col = Map.of("name", "user_name", "created", "created_at").getOrDefault(sort, "id");
String d = "desc".equalsIgnoreCase(dir) ? "DESC" : "ASC";
```

Chỉ `col` và `d` đã kiểm mới đi vào `${}`. Test: gửi `sort=id;DROP TABLE users` thì kết quả vẫn sắp theo `id`.
::::

### Bài 2: Field luôn `null`

API trả `"createdAt": null` cho mọi user, dù DB có giá trị. SQL là `SELECT id, created_at FROM users`. Log không có lỗi nào. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
MyBatis đổ theo tên. Cột `created_at` không khớp field `createdAt` nên bị bỏ qua, không báo lỗi. Sửa một trong ba cách: bật `map-underscore-to-camel-case: true`, đặt alias `created_at AS createdAt`, hoặc viết `resultMap` ánh xạ rõ. Thêm test kiểm mọi field khác `null` sau khi đọc.
::::

## Tóm tắt

- MyBatis: bạn viết SQL, nó gắn tham số và đổ kết quả.
- Mapper interface và XML ghép với nhau bằng `namespace` + `id`.
- `#{}` cho mọi giá trị; `${}` chỉ cho tên cột đã whitelist.
- Cột không khớp field thì field `null` im lặng: bật camelCase hoặc dùng resultMap.

Đọc thêm: [MyBatis nâng cao](/posts/mybatis-nang-cao-dynamic-sql-cache-batch).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| SQL mapper | /ˌes kjuː ˈel ˈmæpə/ | thư viện đổ kết quả SQL vào object | "MyBatis is a SQL mapper, not a full ORM." |
| mapper interface | /ˈmæpər ˈɪntəfeɪs/ | interface khai báo các câu SQL | "MyBatis generates a proxy for each mapper interface." |
| bind parameter | /baɪnd pəˈræmɪtə/ | gắn tham số vào dấu `?` | "`#{}` binds a parameter, so the value is never parsed as SQL." |
| string substitution | /strɪŋ ˌsʌbstɪˈtjuːʃn/ | dán chuỗi thẳng vào SQL | "`${}` is string substitution; only use it with a whitelist." |
| result map | /rɪˈzʌlt mæp/ | luật ánh xạ cột vào field | "We use a result map when column names don't follow camelCase." |
| whitelist | /ˈwaɪtlɪst/ | danh sách giá trị cho phép | "Sort columns are checked against a whitelist before reaching SQL." |
