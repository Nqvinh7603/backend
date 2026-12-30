---
title: "MyBatis với Spring Boot: mapper, #{} và ${}, resultMap"
description: "Bảng 80 cột, báo cáo JOIN 6 bảng, câu SQL nào cũng phải qua DBA duyệt. Viết mapper MyBatis đầu tiên cho dự án như vậy, gặp field null mà không ai báo lỗi, gặp chỗ hở SQL injection của ${}, rồi xem lúc nào JPA vẫn đỡ việc hơn."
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
Với MyBatis, bạn tự viết SQL, còn nó gắn tham số và đổ kết quả vào object. Mọi giá trị đi qua `#{}`; `${}` chép nguyên chuỗi vào câu lệnh nên chỉ dùng cho tên cột đã so với danh sách cho phép. Tên cột không khớp tên field thì field để `null` mà không báo gì, nên bật `map-underscore-to-camel-case` ngay từ đầu.
:::

Một dự án ngân hàng có bảng khách hàng 80 cột, báo cáo tháng JOIN 6 bảng, và DBA phải duyệt mọi câu SQL. JPA sinh SQL lúc chạy nên không có sẵn câu nào để duyệt. JDBC thuần thì phải tự đọc từng cột. MyBatis nằm giữa: bạn viết SQL, nó gắn tham số, chạy và chuyển từng dòng thành object.

## Viết mapper interface với @Mapper và @Select

**Bạn chỉ viết interface có câu SQL. MyBatis tạo proxy lúc khởi động và chạy câu SQL ứng với method được gọi.**

Thêm `mybatis-spring-boot-starter` (Spring Boot 4 thì lấy dòng 4.x), rồi viết:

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
User u = userMapper.findById(7);           // User(id=7, userName=an, status=ACTIVE)
```

```mermaid
flowchart TB
  C["Service gọi userMapper.findById(7)"] --> P["Proxy do MyBatis tạo"]
  P --> K["Tìm SQL theo namespace + id"]
  K --> S["PreparedStatement: WHERE id = ?"]
  S --> R["Đổ cột vào field"]
  R --> O["Trả về object User"]
```

MyBatis không tự lưu object như JPA. Muốn sửa dòng nào thì viết câu `UPDATE` cho dòng đó.

## Bật map-underscore-to-camel-case để field không bị null

**MyBatis ghép cột với field theo tên. Tên không khớp thì field là `null` mà không có cảnh báo.**

| Trường hợp | Cách xử lý |
| --- | --- |
| `user_name` và `userName` | Bật `map-underscore-to-camel-case` |
| Tên viết tắt như `cust_nm` | Đặt alias trong `SELECT`, hoặc `resultMap` nếu nhiều câu cùng dùng |
| Bảng 80 cột | Viết test đọc lại một dòng rồi kiểm mọi field khác `null` |

Nếu `User` là record, mặc định MyBatis ghép theo thứ tự cột, không xét tên. `findByStatus` chỉ lấy hai cột nên ném lỗi, còn đổi chỗ hai cột cùng kiểu thì dữ liệu vào nhầm field mà không báo gì. Mình dùng class thường.

## Phân biệt #{} và ${} để tránh SQL injection

**Giá trị nào cũng dùng `#{}`. `${}` chép nguyên văn vào câu SQL, chỉ dùng cho tên cột, tên bảng đã qua danh sách cho phép.**

| Cú pháp | Thành | Người dùng gửi `id; DROP TABLE users` |
| --- | --- | --- |
| `#{status}` | Dấu `?`, giá trị gửi riêng | Chỉ là một chuỗi để so sánh |
| `${sort}` | Chữ trong câu SQL | PostgreSQL chạy cả hai câu. MySQL mặc định chặn, nhưng vẫn chèn được subquery vào `ORDER BY` để dò dữ liệu |

Tên cột, tên bảng không đặt được dấu `?`, nên phải so với danh sách viết sẵn trong Java. Khi duyệt code, tìm mọi `${` trong mapper rồi lần xem giá trị từ đâu tới.

## Chuyển câu SQL dài sang file mapper XML

**Câu dài thì chuyển vào `UserMapper.xml` cho dễ đọc và dễ gửi DBA. Code gọi giữ nguyên.**

Ba chỗ phải khớp, sai thì tới lúc gọi method mới hiện `Invalid bound statement (not found)`:

- `namespace` là tên đầy đủ của interface.
- `id` của thẻ trùng tên method.
- File nằm trong chỗ `mybatis.mapper-locations` trỏ tới.

Điều kiện tuỳ chọn, insert nhiều dòng và phân trang nằm ở [phần 2](https://steelreed.com/posts/mybatis-nang-cao-dynamic-sql-cache-batch/).

## Chọn MyBatis hay JPA cho dự án

**Chọn JPA khi phần lớn là thêm sửa xoá. Chọn MyBatis khi SQL phức tạp hoặc phải được duyệt trước.**

| Dự án | Chọn |
| --- | --- |
| Vài chục bảng do team tự thiết kế, chủ yếu thêm sửa xoá | JPA, viết ít code hơn nhiều |
| Schema có sẵn với tên cột lạ, báo cáo nhiều JOIN, SQL phải duyệt | MyBatis |
| Có cả hai | JPA cho thêm sửa xoá, MyBatis cho báo cáo |

Dùng cả hai trong một transaction thì phải `flush()` trước khi gọi mapper, vì MyBatis không thấy thay đổi JPA còn giữ trong bộ nhớ.

## Bài tập

### Bài 1: Kiểm tra ORDER BY ghép bằng ${}

AI viết `ORDER BY ${sort} ${dir}` và ghi chú: "an toàn vì `sort` lấy từ dropdown trên UI". Bạn có đồng ý không? Sửa thế nào?

::::deep[Lời giải Bài 1]
Không. Dropdown chỉ giới hạn người dùng trình duyệt, còn bằng `curl` thì ai cũng gửi được `sort=id;DROP TABLE users`. Đổi giá trị nhận được thành tên cột viết sẵn:

```java
String col = Map.of("name", "user_name", "created", "created_at").getOrDefault(sort, "id");
String d = "desc".equalsIgnoreCase(dir) ? "DESC" : "ASC";
```

Chỉ `col` và `d` được đi vào `${}`. Test bằng cách gửi đúng chuỗi tấn công ở trên, kết quả phải vẫn sắp theo `id`.
::::

### Bài 2: Tìm lý do field `createdAt` luôn `null`

API trả `"createdAt": null` cho mọi user, dù trong database có giá trị. Câu SQL là `SELECT id, created_at FROM users`, log không có lỗi nào. Chuyện gì xảy ra và bạn sửa ở đâu?

::::deep[Lời giải Bài 2]
Cột tên `created_at`, field tên `createdAt`, không khớp nên bị bỏ qua. Bật `map-underscore-to-camel-case: true` là sửa được cho cả app, nên làm cách này trước. Chỉ một câu bị thì đặt alias `created_at AS createdAt`, hoặc viết `resultMap`.

Sửa xong thì thêm test kiểm mọi field khác `null` sau khi đọc, để cột thêm vào sau này không gặp lại lỗi đó.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| SQL mapper | /ˌes kjuː ˈel ˈmæpə/ | thư viện đổ kết quả SQL vào object | "MyBatis is a SQL mapper, not a full ORM." |
| mapper interface | /ˈmæpər ˈɪntəfeɪs/ | interface khai báo các câu SQL | "MyBatis generates a proxy for each mapper interface." |
| bind parameter | /baɪnd pəˈræmɪtə/ | gắn tham số vào dấu `?` | "`#{}` binds a parameter, so the value is never parsed as SQL." |
| string substitution | /strɪŋ ˌsʌbstɪˈtjuːʃn/ | dán chuỗi thẳng vào SQL | "`${}` is string substitution; only use it with a whitelist." |
| result map | /rɪˈzʌlt mæp/ | luật ánh xạ cột vào field | "We use a result map when column names don't follow camelCase." |
| whitelist | /ˈwaɪtlɪst/ | danh sách giá trị cho phép | "Sort columns are checked against a whitelist before reaching SQL." |
