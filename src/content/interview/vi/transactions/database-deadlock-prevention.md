---
title: "Deadlock trong database là gì? Bạn phòng tránh và xử lý thế nào?"
level: mid
access: pro
order: 230
subtopic: database-locks
tags: [deadlock, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi, optimistic-va-pessimistic-locking]
related: [innodb-gap-lock-next-key-lock, optimistic-vs-pessimistic-locking, concurrent-seat-booking-no-double-sell]
---

## Trả lời ngắn

**Deadlock** là khi các transaction **chờ khoá của nhau thành vòng tròn**: A giữ dòng 1 chờ dòng 2, B giữ dòng 2 chờ dòng 1. Database tự phát hiện và **rollback một bên** (MySQL lỗi 1213, PostgreSQL SQLSTATE `40P01`). Phòng tránh chính: **lấy khoá theo thứ tự nhất quán**, transaction ngắn, index đúng để khoá ít; và luôn có **retry** cho bên bị chọn làm nạn nhân.

## 1. Deadlock hay xảy ra thế nào?

Hai khách cùng chọn ghế 5A và 5B, một người gửi `[5A, 5B]`, người kia `[5B, 5A]`: mỗi bên khoá ghế đầu rồi chờ ghế thứ hai. Sửa bằng cách **sắp xếp trước khi khoá**:

```sql
SELECT id FROM seat
WHERE flight_id = ? AND seat_no IN ('5A','5B')
ORDER BY id
FOR UPDATE;          -- ai cũng khoá theo cùng thứ tự
```

## 2. Chuyển tiền thì khoá theo thứ tự nào?

Quy tắc "trừ nguồn trước, cộng đích sau" **không** chống deadlock: A→B và B→A vẫn khoá ngược nhau. Phải khoá theo **thứ tự id tài khoản** (nhỏ trước), bất kể chiều chuyển.

## 3. Biện pháp khác?

- **Transaction ngắn**, không gọi API ngoài khi đang giữ khoá.
- **Index đúng** để UPDATE không quét và khoá thừa; MySQL cân nhắc READ COMMITTED để bớt gap lock.
- **Tránh "SELECT FOR UPDATE id chưa có rồi INSERT"**: dùng `ON DUPLICATE KEY`/`ON CONFLICT`.
- **Giới hạn thời gian chờ**: `lock_timeout` (PostgreSQL), `innodb_lock_wait_timeout` (MySQL).

## 4. Điều tra ở đâu?

- **MySQL**: `SHOW ENGINE INNODB STATUS` (mục LATEST DETECTED DEADLOCK), bật `innodb_print_all_deadlocks`.
- **PostgreSQL**: chi tiết nằm trong log; bật `log_lock_waits`.

## Tóm tắt

- Deadlock: chờ khoá vòng tròn; DB rollback một bên.
- Khoá theo thứ tự nhất quán (sắp theo id).
- Transaction ngắn, index đúng.
- Retry bên bị huỷ, ngoài transaction.

## Câu hỏi nối tiếp

- **Thỉnh thoảng deadlock có bình thường không?** Ở hệ tải cao thì có; quan trọng là retry được và theo dõi tần suất.
- **Retry đặt ở đâu?** Ngoài transaction, giới hạn số lần, có jitter (độ trễ ngẫu nhiên).
- **Deadlock khác lock wait timeout?** Deadlock bị phát hiện ngay và một bên bị huỷ; lock wait chỉ là chờ quá lâu.
- **Bẫy:** "Deadlock là bug của database." Nó là hệ quả của thứ tự lấy khoá trong code ứng dụng.
