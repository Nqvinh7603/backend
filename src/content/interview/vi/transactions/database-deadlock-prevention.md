---
title: "Deadlock trong database là gì? Bạn phòng tránh và xử lý thế nào?"
level: mid
access: pro
order: 230
subtopic: database-locks
tags: [deadlock, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi, optimistic-va-pessimistic-locking]
related: [innodb-gap-lock-next-key-lock, optimistic-vs-pessimistic-locking, concurrent-seat-booking-no-double-sell]
quiz:
  question: "Hai transaction chuyển tiền ngược chiều A→B và B→A, mỗi bên khoá tài khoản nguồn trước. Cách phòng deadlock chính là gì?"
  options:
    - "Tăng `innodb_lock_wait_timeout` để hai bên chờ lâu hơn"
    - "Đổi sang SERIALIZABLE cho mọi giao dịch chuyển tiền"
    - "Luôn khoá tài khoản có id nhỏ hơn trước, bất kể chiều chuyển"
    - "Để database tự phát hiện, bên bị huỷ không cần retry"
  answer: 2
  why: "Deadlock là vòng chờ; khoá theo thứ tự nhất quán (id nhỏ trước) thì không thể thành vòng. Tăng timeout chỉ làm chờ lâu hơn, còn bên bị database rollback vẫn phải được retry."
---

## Trả lời ngắn

**Deadlock** là khi các transaction **chờ khoá của nhau thành vòng tròn**. Database tự phát hiện và **rollback một bên**; phòng chính là **lấy khoá theo thứ tự nhất quán**, và luôn **retry** bên bị huỷ.

```mermaid
flowchart TD
  A["Tx A khoá ghế 5A"] -->|"chờ 5B"| B["Tx B khoá ghế 5B"]
  B -->|"chờ 5A"| A
  A --> V["DB phát hiện vòng<br/>rollback một bên"]
  V --> R["App retry<br/>ngoài transaction"]
  B -.->|"phòng"| O["Khoá theo thứ tự id<br/>ORDER BY id FOR UPDATE"]
```

**3 ý phải nói:**

1. DB tự phát hiện và **rollback một bên**: MySQL lỗi **1213**, PostgreSQL SQLSTATE **`40P01`**; luôn **retry** bên bị huỷ, ngoài transaction.
2. Phòng chính: **khoá theo thứ tự nhất quán** (sắp theo id); chuyển tiền thì khoá **tài khoản id nhỏ trước**, bất kể chiều chuyển.
3. **Transaction ngắn**, **index đúng** để khoá ít, giới hạn chờ bằng `lock_timeout` / `innodb_lock_wait_timeout`; điều tra bằng `SHOW ENGINE INNODB STATUS` hoặc log PostgreSQL.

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

## Câu hỏi nối tiếp

- **Thỉnh thoảng deadlock có bình thường không?** Ở hệ tải cao thì có; quan trọng là retry được và theo dõi tần suất.
- **Retry đặt ở đâu?** Ngoài transaction, giới hạn số lần, có jitter (độ trễ ngẫu nhiên).
- **Deadlock khác lock wait timeout?** Deadlock bị phát hiện ngay và một bên bị huỷ; lock wait chỉ là chờ quá lâu.
- **Bẫy:** "Deadlock là bug của database." Nó là hệ quả của thứ tự lấy khoá trong code ứng dụng.
