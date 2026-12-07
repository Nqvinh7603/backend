# Ghép chuỗi người dùng nhập vào JPQL

`q` và `sort` đi thẳng vào câu JPQL, và Hibernate parse cả chuỗi thành câu truy vấn. Với `q = x' or '1'='1`, dấu nháy đóng chuỗi literal và mệnh đề `where` luôn đúng: trả mọi người dùng. `sort` còn dễ hơn vì nằm sau `order by u.`, không qua lowercase, không có dấu nháy phải đóng: `id, case when u.passwordHash like '$2a$10$a%' then 0 else 1 end` đổi thứ tự kết quả theo từng ký tự hash, đủ để dò dữ liệu kiểu boolean-based blind.

`@PreAuthorize` chỉ thu hẹp ai gọi được, không làm câu an toàn: tài khoản admin hỗ trợ bị lộ hay một request CSRF là đủ.

Sửa: tham số bind (`:pattern`, `setParameter`) cho giá trị, whitelist tên cột cho `order by` (tên cột không bind được). Escape thêm `%` và `_` trong từ khoá nếu muốn tìm đúng ký tự đó.
