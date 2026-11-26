---
title: "Deadlock trong database là gì? Bạn phòng tránh và xử lý thế nào?"
level: mid
access: pro
order: 70
tags: [deadlock, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi, optimistic-va-pessimistic-locking]
related: [innodb-gap-lock-next-key-lock, optimistic-vs-pessimistic-locking, concurrent-seat-booking-no-double-sell]
---

## Trả lời ngắn

Deadlock là khi hai (hoặc nhiều) transaction chờ khoá của nhau thành vòng tròn: A giữ dòng 1 chờ dòng 2, B giữ dòng 2 chờ dòng 1. Database tự phát hiện và rollback một bên (MySQL lỗi 1213, PostgreSQL SQLSTATE `40P01`). Phòng tránh chính là lấy khoá theo một thứ tự nhất quán, giữ transaction ngắn, có index đúng để khoá ít; và luôn có retry cho transaction bị chọn làm nạn nhân.

## Giải thích sâu

Hai khách cùng chọn ghế 5A và 5B, nhưng một người gửi `[5A, 5B]`, người kia `[5B, 5A]`: mỗi bên khoá ghế đầu rồi chờ ghế thứ hai. Sửa bằng cách sắp xếp trước khi khoá:

```sql
SELECT id FROM seat
WHERE flight_id = ? AND seat_no IN ('5A','5B')
ORDER BY id
FOR UPDATE;
```

Chuyển tiền cũng vậy: quy tắc "trừ tài khoản nguồn trước, cộng đích sau" không chống deadlock, vì A→B và B→A vẫn khoá ngược thứ tự. Phải khoá theo thứ tự id tài khoản (nhỏ trước), bất kể chiều chuyển.

Các biện pháp khác:

- Transaction ngắn, không gọi API ngoài khi đang giữ khoá.
- Index đúng để UPDATE không quét và khoá thừa; ở MySQL cân nhắc READ COMMITTED để bớt gap lock.
- Tránh mẫu "SELECT FOR UPDATE id chưa có rồi INSERT"; dùng `INSERT ... ON DUPLICATE KEY`/`ON CONFLICT`.
- Đặt `lock_timeout`/`innodb_lock_wait_timeout` để chờ khoá không kéo dài vô hạn.

Điều tra: `SHOW ENGINE INNODB STATUS` (LATEST DETECTED DEADLOCK), bật `innodb_print_all_deadlocks`; PostgreSQL ghi chi tiết vào log và có `log_lock_waits`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: deadlock thỉnh thoảng có bình thường không? Ở hệ tải cao thì có; quan trọng là retry được và theo dõi tần suất.
- Ý Senior: retry phải ở ngoài transaction và giới hạn số lần, có jitter.
- **Hiểu lầm thường gặp:** deadlock là bug của database. Nó là hệ quả của thứ tự lấy khoá trong code ứng dụng.
