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
---

## Trả lời ngắn

**ACID** là bốn tính chất của transaction: **Atomicity** (tất cả hoặc không), **Consistency** (hợp lệ sang hợp lệ), **Isolation** (không thấy trạng thái dở dang của nhau), **Durability** (commit rồi thì không mất). Atomicity dựa vào **undo log**, durability dựa vào **write-ahead log**.

```mermaid
flowchart TD
  U["UPDATE trong transaction"] --> L["Undo: giá trị cũ<br/>InnoDB"]
  U --> R["Redo/WAL: thay đổi mới"]
  R -->|"COMMIT: fsync log"| D["Đã bền<br/>trang bẩn ghi sau"]
  L -->|"ROLLBACK hoặc crash"| A["Huỷ thay đổi chưa commit"]
```

**3 ý phải nói:**

1. **A**: tất cả hoặc không; **C**: giữ ràng buộc; **I**: không thấy dở dang; **D**: đã commit là bền.
2. **Durability nhờ WAL**: log xuống đĩa trước dữ liệu, commit chỉ cần `fsync` log tuần tự; crash thì **phát lại redo**.
3. **Atomicity** nhờ **undo log** (InnoDB) hoặc đánh dấu aborted (PostgreSQL); **Consistency** là trách nhiệm chung của DB và ứng dụng.

## 1. Bốn chữ nghĩa là gì?

- **Atomicity**: chuyển tiền trừ bên A mà lỗi trước khi cộng bên B thì cả hai bị huỷ.
- **Consistency**: giữ mọi constraint (FK, unique, check) và bất biến nghiệp vụ.
- **Isolation**: mức độ tuỳ isolation level.
- **Durability**: commit trả về OK là dữ liệu đã an toàn trên đĩa.

## 2. Write-ahead log hoạt động thế nào?

Trước khi trang dữ liệu đã sửa được ghi xuống file, **bản ghi log mô tả thay đổi phải nằm trên đĩa**. Commit chỉ cần `fsync` log (ghi tuần tự, nhanh) thay vì ghi ngẫu nhiên hàng loạt trang. Trang "bẩn" được ghi dần sau, lúc checkpoint.

## 3. Redo log khác undo log ra sao?

| Tiêu chí | Redo log / WAL | Undo log (InnoDB) |
|---|---|---|
| Ghi gì | Thay đổi "sau" | Giá trị "trước" khi sửa |
| Dùng để | Phát lại sau crash (durability) | Rollback (atomicity), dựng bản cũ cho MVCC |
| Vòng đời | Tái dùng sau checkpoint | Xoá (purge) khi không còn transaction nào cần |

## 4. Crash thì phục hồi ra sao?

1. Phát lại **redo** để có mọi thay đổi đã commit.
2. Dùng **undo** để huỷ transaction chưa commit.

PostgreSQL không có undo log: phiên bản cũ nằm ngay trong bảng, transaction chưa commit chỉ bị đánh dấu aborted.

## Câu hỏi nối tiếp

- **`innodb_flush_log_at_trx_commit=2` hay `synchronous_commit=off` đánh đổi gì?** Nhanh hơn, có thể mất khoảng 1 giây giao dịch khi OS hoặc máy sập.
- **Hệ phân tán thì durability sao?** Còn phụ thuộc replication: failover sang replica async có thể mất giao dịch đã commit.
- **Ai giữ "số dư không âm"?** Ứng dụng, trong transaction; hoặc `CHECK` constraint nếu biểu diễn được.
- **Bẫy:** "C của ACID giống C của CAP." C của CAP là linearizability (mọi node thấy cùng một thứ tự) giữa các node, khác hẳn.

::::deep[Một lần chuyển tiền đi qua cả bốn chữ]
A có 500, B có 200; A chuyển 100 cho B.

```sql
BEGIN;
UPDATE account SET balance = balance - 100 WHERE id = 'A';  -- 400
UPDATE account SET balance = balance + 100 WHERE id = 'B';  -- 300
COMMIT;
```

- **A**: lệnh thứ hai lỗi (mất kết nối) thì lệnh thứ nhất cũng bị huỷ; A không mất 100 vô cớ.
- **C**: tổng A + B trước và sau đều là 700; `CHECK (balance >= 0)` làm giao dịch rút quá số dư bị từ chối.
- **I**: cùng lúc C chuyển 50 cho B; hai transaction không ghi đè nhau, B cuối cùng là 350, không phải 300 hay 250. Mức bảo vệ cụ thể tuỳ isolation level và cách viết (`balance = balance + 100` an toàn hơn đọc lên rồi ghi đè).
- **D**: đã báo "chuyển thành công" thì máy sập ngay sau đó, khởi động lại vẫn thấy 400 và 300.
::::
