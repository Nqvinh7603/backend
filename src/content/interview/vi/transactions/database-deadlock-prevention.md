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
  wrong:
    - "Timeout dài hơn không gỡ được vòng chờ. Hai bên vẫn kẹt nhau, chỉ là kẹt lâu hơn."
    - "SERIALIZABLE không đổi thứ tự lấy khoá. Nó còn khoá nhiều hơn, nên xung đột chỉ tăng thêm."
    - "Phát hiện là xử lý sau khi đã deadlock, không phải phòng. Bên bị rollback mà không retry thì lần chuyển tiền đó mất."
---

## Trả lời ngắn

Deadlock là khi các transaction chờ khoá của nhau thành vòng. Cách phòng chính là luôn lấy khoá theo cùng một thứ tự.

```mermaid
flowchart TD
  A["Tx A khoá ghế 5A"] -->|"chờ 5B"| B["Tx B khoá ghế 5B"]
  B -->|"chờ 5A"| A
  A --> V["DB phát hiện vòng<br/>rollback một bên"]
  V --> R["App retry<br/>ngoài transaction"]
  B -.->|"phòng"| O["Khoá theo thứ tự id<br/>ORDER BY id FOR UPDATE"]
```

**3 ý phải nói:**

1. Database tự huỷ một bên, ứng dụng phải retry.
2. Khoá theo thứ tự cố định, ví dụ id nhỏ trước.
3. Transaction ngắn, index đúng để khoá ít.

## 1. Hai lệnh chuyển tiền ngược chiều khoá chéo nhau

An chuyển tiền cho Bình đúng lúc Bình chuyển cho An, và code luôn khoá tài khoản nguồn trước. Transaction thứ nhất khoá tài khoản An rồi chờ Bình. Transaction thứ hai đã khoá Bình và đang chờ An.

Database phát hiện vòng chờ này, rollback một transaction và trả lỗi deadlock cho nó. Transaction còn lại chạy tiếp bình thường.

## 2. Khoá tài khoản theo thứ tự id

Quy tắc "khoá nguồn trước" cho ra thứ tự khác nhau tuỳ chiều chuyển. Sắp theo id thì cả hai transaction đều xin tài khoản có id nhỏ trước, bên đến sau chờ ngay từ khoá đầu tiên nên không tạo thành vòng.

```sql
SELECT id FROM account WHERE id IN (?, ?)
ORDER BY id FOR UPDATE;   -- ai cũng khoá cùng thứ tự
```

## 3. Giữ ít khoá, trong thời gian ngắn

Khó bắt mọi câu lệnh trong hệ thống theo đúng một thứ tự, nên vẫn cần giảm khả năng va chạm:

- Không gọi API ngoài khi transaction đang giữ khoá.
- Có index cho điều kiện `WHERE`, nếu không InnoDB khoá cả những dòng nó chỉ quét qua.
- Đặt giới hạn chờ: `lock_timeout` (PostgreSQL), `innodb_lock_wait_timeout` (MySQL).

Khi deadlock vẫn xảy ra, xem hai câu SQL liên quan bằng `SHOW ENGINE INNODB STATUS` trên MySQL hoặc trong log của PostgreSQL. Từ đó tìm ra chỗ code lấy khoá sai thứ tự.

## Câu hỏi nối tiếp

- **Mã lỗi deadlock là gì?** MySQL 1213, PostgreSQL `40P01`.
- **Retry mấy lần?** Vài lần, mỗi lần chờ thêm một khoảng ngẫu nhiên để hai bên không đụng lại nhau.
- **Bẫy:** Retry đặt bên trong transaction cũ thì không có tác dụng, vì database đã huỷ transaction đó. Phải mở transaction mới và chạy lại từ đầu.
