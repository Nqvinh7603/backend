# SQL injection qua tham số sort và direction

`sort` và `direction` được nối nguyên văn vào sau `order by`. `sort=(case when (select substr(password_hash,1,1) from app_user where id=1)='$' then o.total else o.id end)` cho kẻ tấn công đọc từng ký tự của giá trị bất kỳ qua thứ tự dòng trả về (blind injection), một số driver còn nhận cả câu lệnh nối tiếp như `; delete from orders`. Bind tham số không cứu được chỗ này: `order by ?` chỉ sắp theo một hằng số, vì placeholder chỉ thay cho giá trị, không thay cho tên cột hay từ khoá.

Sửa: đổi giá trị từ request qua một whitelist, ví dụ `Map.of("date", "o.order_date", "customer", "c.full_name", "total", "o.total")`, giá trị khác trả 400; chiều sắp chỉ nhận `asc` hoặc `desc` (dùng enum).
