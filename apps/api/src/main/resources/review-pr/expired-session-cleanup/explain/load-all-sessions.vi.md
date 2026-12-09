# Nạp mọi phiên lên bộ nhớ chỉ để xoá vài phiên

`findAll()` đọc cả bảng `user_session`, kể cả phiên còn hạn, rồi mới lọc trong Java. Phiên sống 30 ngày, bảng có 1,5 triệu dòng thì cứ 10 phút job lại kéo 1,5 triệu dòng qua mạng và tạo 1,5 triệu entity: hàng trăm MB heap, GC dừng lâu, bảng lớn thêm là OutOfMemoryError. Sau đó `deleteAll(expired)` xử lý từng entity một: mỗi dòng một câu `SELECT` theo id và một câu `DELETE`, 50.000 phiên hết hạn là 100.000 câu lệnh.

Sửa: để database làm trong một câu: `@Modifying @Query("delete from UserSession s where s.expiresAt < :now")` gọi trong method có `@Transactional`, kèm index trên `expires_at`. Tồn đọng quá lớn thì xoá theo lô vài nghìn dòng mỗi lần chạy.
