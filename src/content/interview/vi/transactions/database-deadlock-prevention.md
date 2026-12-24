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

**Deadlock** là các transaction **chờ khoá của nhau thành vòng tròn**. Database tự **huỷ một bên**. Phòng bằng cách **khoá theo cùng một thứ tự**.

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

## 1. Deadlock xảy ra thế nào?

Giống hai xe ở ngã tư hẹp, mỗi xe chờ xe kia lùi: không ai đi được.

Chuyển tiền A→B và B→A cùng lúc: bên thứ nhất khoá A rồi chờ B, bên thứ hai khoá B rồi chờ A. Quy tắc "khoá nguồn trước" không cứu được.

## 2. Phòng thế nào?

**Luôn khoá theo thứ tự id** (nhỏ trước), bất kể chiều chuyển:

```sql
SELECT id FROM account WHERE id IN (?, ?)
ORDER BY id FOR UPDATE;   -- ai cũng khoá cùng thứ tự
```

## 3. Còn cách nào khác?

- **Transaction ngắn**, không gọi API ngoài khi đang giữ khoá.
- **Index đúng** để UPDATE không quét và khoá thừa.
- **Đặt giới hạn chờ**: `lock_timeout` (PostgreSQL), `innodb_lock_wait_timeout` (MySQL).
- **Xem chi tiết**: `SHOW ENGINE INNODB STATUS` (MySQL), log của PostgreSQL.

## Câu hỏi nối tiếp

- **Mã lỗi deadlock là gì?** MySQL 1213, PostgreSQL `40P01`.
- **Retry đặt ở đâu?** Ngoài transaction, giới hạn số lần, có độ trễ ngẫu nhiên.
- **Bẫy:** "Deadlock là bug của database." Nó do thứ tự lấy khoá trong code ứng dụng.
