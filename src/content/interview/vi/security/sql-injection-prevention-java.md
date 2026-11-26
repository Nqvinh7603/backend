---
title: "SQL injection là gì, phòng thế nào, và dùng PreparedStatement rồi còn lỗ hổng ở đâu?"
level: junior
access: free
order: 40
tags: [owasp, sql-injection, jdbc]
posts: [tan-cong-web-va-owasp-top-10]
related: [owasp-top-10-spring-boot, xss-vs-csrf-and-csp]
---

## Trả lời ngắn

SQL injection xảy ra khi input của người dùng được nối thẳng vào câu SQL, khiến dữ liệu bị hiểu thành lệnh — ví dụ `' OR '1'='1` vượt qua điều kiện WHERE. Cách phòng chính là parameterized query (`PreparedStatement`, JPA named parameter) để driver gửi giá trị tách khỏi câu lệnh. Bổ sung bằng whitelist cho phần không tham số hoá được và tài khoản DB quyền tối thiểu.

## Giải thích sâu

```java
// Sai: nối chuỗi
String sql = "SELECT * FROM users WHERE email = '" + email + "'";
// Đúng: tham số hoá
PreparedStatement ps = conn.prepareStatement("SELECT * FROM users WHERE email = ?");
ps.setString(1, email);
```

### Chỗ PreparedStatement không che được

- **Tên cột/bảng, `ORDER BY`, hướng sắp xếp**: không bind được bằng `?`. Phải map qua whitelist: `Map.of("price", "p.price", "date", "p.created_at")`, giá trị lạ → 400.
- **JPQL/HQL nối chuỗi**: `em.createQuery("... where name = '" + name + "'")` vẫn bị injection (HQL injection).
- **Native query, `@Query(nativeQuery = true)`** có nối chuỗi, hoặc MyBatis dùng `${}` thay vì `#{}`.
- **`LIKE`**: bind được nhưng cần escape `%`/`_` nếu không muốn user điều khiển pattern.
- **Stored procedure** bên trong dùng dynamic SQL (`EXECUTE` + concat).
- **Second-order injection**: dữ liệu đã lưu an toàn, sau đó bị một job khác lấy ra nối vào SQL.
- **`IN (...)` động**: sinh đúng số dấu `?` thay vì nối danh sách.

### Phòng thủ nhiều lớp

User DB của ứng dụng không có quyền DDL, không dùng superuser; tách user đọc/ghi nếu cần. Bật cảnh báo cho lỗi cú pháp SQL bất thường trong log, và chạy SAST (Semgrep, SonarQube) để bắt nối chuỗi trong code review.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Escape ký tự đặc biệt thay cho PreparedStatement được không?" → không nên; escape dễ sót theo charset và dialect.
- Ý ghi điểm: nêu cụ thể `ORDER BY` + whitelist và MyBatis `${}` — cho thấy kinh nghiệm thật.
- Nhắc ORM không tự động an toàn nếu bạn tự build chuỗi query; Criteria API/QueryDSL an toàn hơn cho query động.
- **Hiểu lầm thường gặp:** "Validate input ở frontend là đủ" — kẻ tấn công gọi API trực tiếp.
