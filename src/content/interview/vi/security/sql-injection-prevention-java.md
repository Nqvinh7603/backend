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

**SQL injection** là khi input được **nối thẳng vào câu SQL** và bị hiểu thành lệnh. Phòng bằng **query có tham số**; phần không bind được thì **whitelist**.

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

## 1. Sai và đúng trông thế nào?

Giống điền phiếu: nối chuỗi là để khách tự viết thêm dòng lệnh vào phiếu; tham số là khách chỉ được điền vào ô trống có sẵn.

```java
"SELECT * FROM users WHERE name = '" + name + "'"      // name = "' OR '1'='1" → lộ hết
var ps = conn.prepareStatement("SELECT * FROM users WHERE name = ?");
ps.setString(1, name);                                  // an toàn: giá trị chỉ là dữ liệu
```

## 2. `PreparedStatement` không che được chỗ nào?

- Tên cột, hướng sắp xếp: không bind được, phải chọn từ danh sách cho phép.
- JPQL hoặc native query vẫn nối chuỗi.
- MyBatis `${}` (nối chuỗi) thay vì `#{}` (tham số).

```java
String column = sort != null && Set.of("name", "created_at").contains(sort) ? sort : "created_at";
```

## 3. Phòng thủ nhiều lớp gồm gì?

- User DB của ứng dụng không có quyền DDL, không phải superuser.
- Công cụ quét code (Semgrep, SonarQube) bắt chỗ nối chuỗi.
- Không trả lỗi SQL chi tiết ra ngoài.

## Câu hỏi nối tiếp

- **Second-order injection là gì?** Dữ liệu bẩn lưu vào DB trước, sau đó bị nối vào câu SQL khác.
- **JPA có tự an toàn không?** Chỉ khi dùng tham số; nối chuỗi trong `@Query` vẫn bị.
- **Bẫy:** "Escape dấu nháy là đủ." Dễ sót trường hợp; dùng tham số hoặc whitelist.
