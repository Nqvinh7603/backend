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

ACID là bốn tính chất của transaction: làm hết hoặc không làm gì, giữ đúng ràng buộc, không lộ thay đổi dở dang, đã commit thì không mất.

```mermaid
flowchart TD
  U["UPDATE trong transaction"] --> L["Undo: giá trị cũ<br/>InnoDB"]
  U --> R["Redo/WAL: thay đổi mới"]
  R -->|"COMMIT: fsync log"| D["Đã bền<br/>trang bẩn ghi sau"]
  L -->|"ROLLBACK hoặc crash"| A["Huỷ thay đổi chưa commit"]
```

**3 ý phải nói:**

1. Bốn chữ: A, C, I, D.
2. Bền nhờ WAL: ghi log xuống đĩa trước dữ liệu.
3. Tất cả hoặc không nhờ undo log (InnoDB).

## 1. Bốn tính chất trong một lần chuyển khoản

Chuyển 200.000 đồng từ A sang B gồm hai câu `UPDATE`: trừ A, rồi cộng B. Đặt chúng trong một transaction thì:

- Atomicity: lỗi trước khi cộng B thì số dư của A trở lại như cũ.
- Consistency: commit xong, các constraint (foreign key, unique, `CHECK`) vẫn đúng.
- Isolation: transaction khác không thấy lúc A bị trừ mà B chưa được cộng, chặt tới đâu tuỳ isolation level.
- Durability: đã commit thì server sập cũng không mất.

## 2. WAL giữ lại thay đổi khi mất điện sau commit

Lúc commit, trang dữ liệu vừa sửa thường vẫn ở RAM. Database ghi thay đổi vào write-ahead log (WAL), gọi `fsync` để ép log xuống đĩa, rồi `COMMIT` mới trả về.

Khởi động lại sau khi mất điện, database đọc WAL và làm lại (redo) các thay đổi chưa vào file bảng.

## 3. Undo log dùng để rollback, redo log dùng để phục hồi

Redo log (InnoDB) hay WAL (PostgreSQL) ghi thay đổi mới để làm lại sau crash. Undo log của InnoDB giữ giá trị cũ để rollback và cho transaction khác đọc bản cũ.

PostgreSQL không có undo log. Bản dòng cũ nằm lại trong bảng tới khi `VACUUM` dọn.

## Câu hỏi nối tiếp

- **Bỏ `fsync` lúc commit để nhanh hơn được không?** Được (`synchronous_commit = off`, `innodb_flush_log_at_trx_commit = 2`), nhưng máy sập có thể mất tới khoảng 1 giây cuối.
- **Ai giữ "số dư không âm"?** Ứng dụng, hoặc `CHECK (balance >= 0)` ở database.
- **Bẫy:** Lấy chữ C của CAP giải thích cho ACID là trả lời sai. C của CAP là các node cùng thấy một dữ liệu.
