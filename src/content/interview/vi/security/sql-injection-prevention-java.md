---
title: "SQL injection là gì, phòng thế nào, và dùng PreparedStatement rồi còn lỗ hổng ở đâu?"
level: junior
access: pro
order: 210
subtopic: web-attacks
tags: [owasp, sql-injection, jdbc]
posts: [tan-cong-web-va-owasp-top-10]
related: [owasp-top-10-spring-boot, xss-vs-csrf-and-csp]
quiz:
  question: "Code đã dùng `PreparedStatement` cho mọi giá trị, nhưng `ORDER BY` lấy thẳng tên cột từ query param `sort`. Cách an toàn là gì?"
  options:
    - "So `sort` với whitelist các tên cột cho phép"
    - "Bind `sort` bằng `setString` như mọi tham số khác"
    - "Escape dấu nháy trong `sort` là đủ"
    - "Không cần làm gì, `PreparedStatement` đã che hết"
  answer: 0
  why: "Tham số chỉ bind được giá trị, không bind được tên cột hay hướng sắp xếp; bind vào thì DB coi là hằng chuỗi. Phần không bind được phải whitelist, escape thủ công thì dễ sót."
  wrong:
    - "An toàn nhưng vô dụng: `ORDER BY 'price'` là sắp theo một hằng chuỗi, nên kết quả không theo cột nào cả."
    - "Tên cột không nằm trong dấu nháy, nên payload như `(SELECT ...)` chèn được SQL mà chẳng cần dấu nháy nào."
    - "`PreparedStatement` chỉ bảo vệ giá trị bind qua `?`. `sort` ở đây được nối thẳng vào chuỗi SQL."
---

## Trả lời ngắn

SQL injection xảy ra khi input được nối vào câu SQL và DB chạy nó như lệnh. Giá trị thì truyền bằng tham số, tên cột thì whitelist.

```mermaid
flowchart TD
  Q{"Input đi vào đâu?"} -->|"giá trị WHERE, INSERT"| B["Bind thành tham số"]
  Q -->|"tên cột, ORDER BY"| W["Whitelist, lạ thì 400"]
  Q -->|"LIKE"| L["Bind + escape % _"]
  Q -->|"IN động"| I["Sinh đủ số dấu ?"]
```

**3 ý phải nói:**

1. Luôn dùng `PreparedStatement` hoặc tham số JPA.
2. Tên cột, `ORDER BY` phải whitelist.
3. User DB chỉ có quyền tối thiểu.

## 1. `PreparedStatement` chặn được `' OR '1'='1`

Có người gõ `' OR '1'='1` vào ô tìm tên. Dòng nối chuỗi dưới đây biến thành `WHERE name = '' OR '1'='1'`. Vế sau luôn đúng nên DB trả về cả bảng `users`.

```java
"SELECT * FROM users WHERE name = '" + name + "'"      // name = "' OR '1'='1" → lộ hết
var ps = conn.prepareStatement("SELECT * FROM users WHERE name = ?");
ps.setString(1, name);                                  // an toàn: giá trị chỉ là dữ liệu
```

Với dấu `?`, câu SQL cố định, giá trị đi riêng. DB tìm người có tên đúng là `' OR '1'='1`, không thấy ai, trả về rỗng.

## 2. Tên cột trong `ORDER BY` phải kiểm bằng danh sách cho phép

Với tham số `sort`, `ORDER BY ?` không giúp được, vì DB coi giá trị bind là hằng chuỗi chứ không coi là tên cột. Phải tự đối chiếu với danh sách cho phép:

```java
String column = sort != null && Set.of("name", "created_at").contains(sort) ? sort : "created_at";
```

Giá trị lạ ở đây rơi về `created_at`; API công khai thì nên trả 400. Hướng `ASC`/`DESC` cũng làm như vậy.

Khi review, tìm thêm `@Query` hay native query ghép bằng dấu `+`, và `${}` trong MyBatis. `${}` nối chuỗi, `#{}` mới là tham số.

## 3. Giới hạn quyền user DB để giảm thiệt hại

Sót một chỗ nối chuỗi thì thiệt hại tuỳ user DB của app được làm gì. Đừng cho nó quyền DDL hay superuser, để một lỗ hổng không kéo theo việc xoá bảng. Lỗi SQL chi tiết chỉ ghi log, không trả ra ngoài. Cho Semgrep hoặc SonarQube quét trong CI để bắt chỗ nối chuỗi trước khi merge.

## Câu hỏi nối tiếp

- **Second-order injection là gì?** Dữ liệu bẩn lưu vào DB trước, sau đó bị nối vào câu SQL khác.
- **JPA có tự an toàn không?** Chỉ khi dùng tham số; nối chuỗi trong `@Query` vẫn bị.
- **Bẫy:** Escape dấu nháy không cứu được `ORDER BY`: tên cột không nằm trong nháy, nên payload chẳng cần dấu nháy nào.
