---
title: "ACID là gì? Database đảm bảo atomicity và durability bằng cách nào?"
level: junior
access: free
order: 110
subtopic: acid-isolation
tags: [acid, wal, redo-log]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, mvcc-read-view-innodb-postgresql]
quiz:
  question: "Server mất điện ngay sau khi `COMMIT` trả về thành công, trang dữ liệu chưa kịp ghi xuống đĩa. Khởi động lại thì sao?"
  options:
    - "Thay đổi mất, vì dữ liệu chưa nằm trong file bảng"
    - "Thay đổi còn: WAL đã `fsync` lúc commit, khởi động sẽ phát lại redo"
    - "Chỉ còn một phần, tuỳ trang nào đã kịp ghi xuống đĩa"
    - "Database rollback bằng undo log vì trang chưa ghi xong"
  answer: 1
  why: "Durability dựa vào write-ahead log: commit chỉ trả về khi log đã `fsync`, trang dữ liệu bẩn ghi sau. Crash thì phát lại redo từ WAL; undo log là để huỷ thay đổi chưa commit, không phải thay đổi đã commit."
  wrong:
    - "`COMMIT` chỉ trả về sau khi WAL đã nằm trên đĩa. Trang dữ liệu chưa ghi sẽ được dựng lại từ WAL khi khởi động."
    - "Recovery phát lại WAL cho mọi trang chưa kịp ghi, nên transaction được khôi phục trọn vẹn chứ không dở dang."
    - "Undo dành cho transaction chưa commit. Transaction này đã commit nên recovery làm lại (redo), không huỷ."
---

## Trả lời ngắn

**ACID** là bốn lời hứa của transaction: **tất cả hoặc không**, **luôn hợp lệ**, **không thấy việc dở của nhau**, **commit rồi không mất**.

```mermaid
flowchart TD
  U["UPDATE trong transaction"] --> L["Undo: giá trị cũ<br/>InnoDB"]
  U --> R["Redo/WAL: thay đổi mới"]
  R -->|"COMMIT: fsync log"| D["Đã bền<br/>trang bẩn ghi sau"]
  L -->|"ROLLBACK hoặc crash"| A["Huỷ thay đổi chưa commit"]
```






**3 ý phải nói:**

1. Bốn chữ: A, C, I, D.
2. Bền nhờ **WAL**: ghi log xuống đĩa trước dữ liệu.
3. Tất cả hoặc không nhờ **undo log** (InnoDB).

## 1. Bốn chữ nghĩa là gì?

Giống chuyển khoản ở ngân hàng: tiền rời tài khoản A thì phải tới tài khoản B, không có chuyện "mất giữa đường".

- **Atomicity**: trừ A xong mà lỗi trước khi cộng B thì huỷ cả hai.
- **Consistency**: luôn giữ constraint (foreign key, unique, `CHECK`).
- **Isolation**: transaction khác không thấy trạng thái dở dang.
- **Durability**: báo commit thành công là dữ liệu đã an toàn.

## 2. Mất điện ngay sau commit thì sao?

Database dùng **write-ahead log (WAL)**: trước khi sửa file dữ liệu, nó ghi "nhật ký thay đổi" xuống đĩa. Commit chỉ trả về khi nhật ký đã `fsync` (ép ghi xuống đĩa). Mất điện thì lúc khởi động lại, nó **phát lại nhật ký (redo)** nên thay đổi vẫn còn.

## 3. Redo log khác undo log ra sao?

| | Redo log / WAL | Undo log |
|---|---|---|
| Ghi gì | Giá trị mới | Giá trị cũ |
| Dùng để | Phục hồi sau crash | Rollback, đọc bản cũ |

PostgreSQL không có undo log: bản cũ nằm trong bảng, `VACUUM` dọn.

## Câu hỏi nối tiếp

- **Bỏ `fsync` lúc commit để nhanh hơn được không?** Được (`synchronous_commit = off`, `innodb_flush_log_at_trx_commit = 2`), nhưng máy sập có thể mất tới khoảng 1 giây transaction cuối.
- **Ai giữ "số dư không âm"?** Ứng dụng, hoặc `CHECK (balance >= 0)` ở database.
- **Bẫy:** "C của ACID giống C của CAP." C của CAP nói về các node thấy cùng dữ liệu, khác hẳn.
