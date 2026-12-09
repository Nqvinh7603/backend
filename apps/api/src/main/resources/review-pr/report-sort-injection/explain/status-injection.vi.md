# SQL injection qua bộ lọc trạng thái

`status` lấy thẳng từ query string rồi dán vào giữa hai dấu nháy. Gửi `status=PAID' union select id, null, email || ':' || password_hash, null, null from app_user --` là báo cáo trả email và password hash của mọi user trong cột `full_name`. Một tài khoản MANAGER, hay ai lấy được tài khoản đó, đọc hoặc sửa được mọi bảng mà user DB của ứng dụng chạm tới. Khoảng ngày truyền bằng `?` không bảo vệ được phần bị nối chuỗi.

Sửa: bind giống ngày: `sql.append(" and o.status = ?")` và thêm `status` vào danh sách tham số. Tốt hơn nữa là nhận `@RequestParam` kiểu enum `OrderStatus`, giá trị sai bị trả 400 trước khi chạy SQL.
