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

Bạn vào một dự án ngân hàng. Bảng khách hàng có 80 cột, báo cáo tháng JOIN 6 bảng, và câu SQL nào lên production cũng phải qua DBA duyệt. Nếu dùng JPA, SQL được sinh ra lúc chạy nên không có sẵn câu nào để đưa DBA duyệt. Nếu dùng JDBC thuần, bạn phải tự đọc từng cột trong 80 cột ra khỏi `ResultSet`.

MyBatis nằm giữa hai cách đó. Bạn viết SQL, còn MyBatis gắn tham số, chạy câu lệnh và chuyển từng dòng kết quả thành object. Nó không theo dõi object để tự lưu như JPA, muốn sửa dòng nào thì bạn viết câu `UPDATE` cho dòng đó.

## Viết mapper interface với @Mapper và @Select

Thêm `mybatis-spring-boot-starter` (Spring Boot 4 thì lấy dòng 4.x), rồi viết một interface:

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

Không có class nào implement `UserMapper` cả. Lúc khởi động, MyBatis tạo ra một proxy; bạn gọi method nào thì nó tìm câu SQL ứng với method đó mà chạy.

```mermaid
flowchart TB
  C["Service gọi userMapper.findById(7)"] --> P["Proxy do MyBatis tạo"]
  P --> K["Tìm SQL theo namespace + id"]
  K --> S["PreparedStatement: WHERE id = ?"]
  S --> R["Đổ cột vào field"]
  R --> O["Trả về object User"]
```

## Bật map-underscore-to-camel-case để field không bị null

Lần chạy đầu tiên rất hay gặp kết quả này: `id` đúng, `status` đúng, `userName` là `null`. MyBatis ghép cột với field theo tên. Cột là `user_name`, field là `userName`, MyBatis coi đó là hai tên khác nhau nên bỏ qua cột này và không cảnh báo gì.

Bật `map-underscore-to-camel-case` như trong đoạn code là sửa được hầu hết các cột. Với cột có tên viết tắt như `cust_nm`, bạn đặt alias trong câu `SELECT`, hoặc viết một `resultMap` nếu nhiều câu cùng dùng tới. Với bảng 80 cột, hãy có một test đọc lại một dòng rồi kiểm mọi field đều khác `null`, vì kiểm bằng mắt rất dễ sót.

Cẩn thận khi `User` là record. Lúc đó mặc định MyBatis gọi constructor và ghép theo thứ tự cột trong `SELECT`, không xét tên. Câu `findByStatus` ở trên chỉ lấy hai cột nên sẽ ném lỗi, còn nếu bạn đổi chỗ hai cột cùng kiểu thì dữ liệu vào nhầm field mà không có lỗi nào. Mình dùng class thường cho kết quả của MyBatis.

## Phân biệt #{} và ${} để tránh SQL injection

Trong `findByStatus`, `#{status}` thành dấu `?` và giá trị được gửi riêng, nên người dùng gõ gì thì database cũng chỉ coi là một chuỗi để so sánh. Còn `${sort}` được chép nguyên văn vào câu lệnh. Nếu ai đó gửi `id; DROP TABLE users`, chuỗi SQL gửi đi sẽ có hai câu lệnh. Driver của PostgreSQL chạy cả hai câu. MySQL mặc định chặn, nhưng kẻ tấn công vẫn chèn được một subquery vào `ORDER BY` để dò dữ liệu.

Vì vậy giá trị nào cũng dùng `#{}`. `${}` chỉ dành cho tên cột và tên bảng, vì không đặt được dấu `?` ở đó, và giá trị phải được so với một danh sách cho phép viết sẵn trong Java. Khi duyệt code, tìm mọi chữ `${` trong các mapper rồi lần xem giá trị từ đâu tới.

## Chuyển câu SQL dài sang file mapper XML

Câu JOIN 6 bảng để trong annotation thì khó đọc, gửi cho DBA cũng khó. Chuyển nó vào `UserMapper.xml`, code gọi giữ nguyên. `namespace` của file phải là tên đầy đủ của interface, `id` của thẻ phải trùng tên method. Sai một chữ, hay file nằm ngoài chỗ `mybatis.mapper-locations` trỏ tới, thì tới lúc gọi method mới hiện lỗi `Invalid bound statement (not found)`. Điều kiện tuỳ chọn, insert nhiều dòng và phân trang nằm ở [phần 2](https://steelreed.com/posts/mybatis-nang-cao-dynamic-sql-cache-batch/).

## Chọn MyBatis hay JPA cho dự án

Nếu dự án có vài chục bảng do team tự thiết kế và phần lớn là thêm sửa xoá, dùng JPA phải viết ít code hơn nhiều. MyBatis đáng chọn khi schema có sẵn với tên cột lạ, báo cáo nhiều JOIN, hay SQL phải duyệt trước như dự án ở đầu bài.

Dùng cả hai trong một app cũng được, JPA cho thêm sửa xoá, MyBatis cho báo cáo. Có điều MyBatis không thấy những thay đổi JPA còn giữ trong bộ nhớ, nên trong cùng một transaction phải `flush()` trước rồi mới gọi mapper.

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
