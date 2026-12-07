# Đọc tồn rồi mới trừ: lost update khi đặt đồng thời

Kiểm `getStock() < quantity` rồi `setStock(stock - quantity)` là check-then-act trên dữ liệu đọc từ trước. Ở READ COMMITTED (mặc định của PostgreSQL), hai transaction cùng đọc `stock = 1` và cùng qua bước kiểm. Hibernate flush `update product set name = ?, stock = 0 where id = ?`: số 0 là giá trị tuyệt đối tính trong Java. Câu update thứ hai chờ khoá dòng, rồi ghi đè đúng số 0 đó. Kết quả: bán 2 món, tồn 0, không lỗi nào.

Sửa: để DB làm phép kiểm và phép trừ trong một câu nguyên tử: `update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty`, cập nhật 0 dòng nghĩa là hết hàng. Cách khác: cột `@Version` (optimistic, retry khi xung đột) hoặc `PESSIMISTIC_WRITE` (`select … for update`, khoá các sản phẩm theo thứ tự id để tránh deadlock).
