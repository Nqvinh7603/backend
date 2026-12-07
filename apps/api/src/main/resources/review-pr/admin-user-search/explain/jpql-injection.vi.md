# Ghép chuỗi người dùng nhập vào JPQL

`q` và `sort` đi thẳng vào câu JPQL, và Hibernate parse cả chuỗi thành câu truy vấn. Với `q = x' or 'a'<>'`, câu thành `like '%x' or 'a'<>'%'`: điều kiện luôn đúng, trả mọi người dùng (payload toàn chữ thường nên qua được `toLowerCase`). `sort` nằm sau `order by u.`, không qua lowercase, không có dấu nháy phải đóng: `id * 0 + case when u.passwordHash like '$2a$10$a%' then 0 else 1 end` làm thứ tự kết quả phụ thuộc từng ký tự hash. Dò lần lượt như vậy (boolean-based blind) đọc được cột và entity mà API không hề trả ra.

`@PreAuthorize` chỉ thu hẹp ai gọi được, không làm câu an toàn: một tài khoản admin bị chiếm, XSS trong trang quản trị, hay một admin cấp thấp vốn không được xem hash là đủ.

Sửa: tham số bind (`:pattern`, `setParameter`) cho giá trị, whitelist tên cột cho `order by` (tên cột không bind được). Cột lạ thì `IllegalArgumentException`, map sang 400 ở `@ControllerAdvice`. Escape thêm `%` và `_` trong từ khoá nếu muốn tìm đúng ký tự đó.
