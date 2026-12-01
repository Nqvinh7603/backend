---
title: "SQL injection là gì, phòng thế nào, và dùng PreparedStatement rồi còn lỗ hổng ở đâu?"
level: junior
access: free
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
---

## Trả lời ngắn

**SQL injection** là khi input được **nối thẳng vào câu SQL** và bị hiểu thành lệnh (`' OR '1'='1`). Cách phòng chính là **parameterized query**: driver gửi giá trị **tách khỏi câu lệnh**; phần không bind được thì **whitelist**.

```mermaid
flowchart TD
  Q{"Input đi vào đâu?"} -->|"giá trị WHERE, INSERT"| B["Bind thành tham số"]
  Q -->|"tên cột, ORDER BY"| W["Whitelist, lạ thì 400"]
  Q -->|"LIKE"| L["Bind + escape % _"]
  Q -->|"IN động"| I["Sinh đủ số dấu ?"]
```

**3 ý phải nói:**

1. Luôn tham số hoá: **`PreparedStatement`**, JPA named parameter, MyBatis **`#{}`** (không phải `${}`).
2. `PreparedStatement` **không che** tên cột/`ORDER BY`, **JPQL/native query nối chuỗi**, và **second-order injection**.
3. Nhiều lớp: user DB **quyền tối thiểu** (không DDL), **SAST** (Semgrep, SonarQube) bắt nối chuỗi.

## 1. Sai và đúng trông thế nào?

```java
// Sai: nối chuỗi
String sql = "SELECT * FROM users WHERE email = '" + email + "'";
// Đúng: tham số hoá
PreparedStatement ps = conn.prepareStatement("SELECT * FROM users WHERE email = ?");
ps.setString(1, email);
```

## 2. PreparedStatement không che được chỗ nào?

- **Tên cột/bảng, `ORDER BY`, hướng sắp xếp**: không bind được bằng `?`. Map qua whitelist: `Map.of("price", "p.price", "date", "p.created_at")`, giá trị lạ → 400.
- **JPQL/HQL nối chuỗi**: `em.createQuery("... where name = '" + name + "'")` vẫn bị injection.
- **Native query** nối chuỗi, hoặc **MyBatis `${}`** thay vì `#{}`.
- **`LIKE`**: bind được nhưng cần escape `%`/`_` nếu không muốn user điều khiển pattern.
- **Stored procedure** dùng dynamic SQL (`EXECUTE` + concat).
- **Second-order injection**: dữ liệu lưu an toàn, sau đó một job khác lấy ra nối vào SQL.
- **`IN (...)` động**: sinh đúng số dấu `?`, không nối danh sách.

## 3. Phòng thủ nhiều lớp gồm gì?

- **User DB** của app không có quyền DDL, không dùng superuser; tách user đọc/ghi nếu cần.
- **Cảnh báo** lỗi cú pháp SQL bất thường trong log.
- **SAST** (Semgrep, SonarQube) bắt nối chuỗi trong code review.

## Câu hỏi nối tiếp

- **Escape ký tự đặc biệt thay PreparedStatement được không?** Không nên; escape dễ sót theo charset và dialect.
- **Dùng ORM là an toàn?** Không, nếu tự build chuỗi query; Criteria API/QueryDSL an toàn hơn cho query động.
- **Dấu hiệu có kinh nghiệm thật?** Nêu được `ORDER BY` + whitelist và MyBatis `${}`.
- **Bẫy:** "Validate input ở frontend là đủ." Kẻ tấn công gọi API trực tiếp.
