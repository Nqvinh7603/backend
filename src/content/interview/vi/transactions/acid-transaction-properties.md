---
title: "ACID là gì? Database đảm bảo atomicity và durability bằng cách nào?"
level: junior
access: free
order: 10
tags: [acid, wal, redo-log]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, mvcc-read-view-innodb-postgresql]
---

## Trả lời ngắn

ACID là bốn tính chất của transaction: Atomicity (tất cả hoặc không gì cả), Consistency (đi từ trạng thái hợp lệ sang trạng thái hợp lệ, giữ mọi constraint), Isolation (transaction đồng thời không thấy trạng thái dở dang của nhau, mức độ tuỳ isolation level), Durability (đã commit thì không mất dù sập máy). Atomicity dựa vào undo log, durability dựa vào write-ahead log (redo log ở InnoDB, WAL ở PostgreSQL).

## Giải thích sâu

Write-ahead logging: trước khi trang dữ liệu đã sửa được ghi xuống file, bản ghi log mô tả thay đổi phải nằm trên đĩa. Commit chỉ cần `fsync` log (ghi tuần tự, nhanh) thay vì ghi ngẫu nhiên hàng loạt trang dữ liệu. Trang "bẩn" được ghi dần sau (checkpoint).

| | Redo log (InnoDB) / WAL | Undo log (InnoDB) |
|---|---|---|
| Ghi gì | Thay đổi vật lý "sau" | Giá trị "trước" khi sửa |
| Dùng để | Phát lại sau crash (durability) | Rollback (atomicity) và dựng phiên bản cũ cho MVCC |
| Vòng đời | Tái dùng sau checkpoint | Xoá (purge) khi không còn transaction nào cần |

Khi crash: database phát lại redo để có mọi thay đổi đã commit, rồi dùng undo để huỷ các transaction chưa commit. PostgreSQL không có undo log: phiên bản cũ nằm ngay trong bảng, và transaction chưa commit chỉ đơn giản bị đánh dấu là aborted.

Consistency là trách nhiệm chung: DB lo constraint (FK, unique, check), còn bất biến nghiệp vụ (tổng tiền không âm) phải do ứng dụng giữ trong transaction.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `innodb_flush_log_at_trx_commit=2` hay `synchronous_commit=off` đánh đổi gì? Nhanh hơn, có thể mất ~1 giây giao dịch khi OS/máy sập.
- Ý Senior: durability của hệ phân tán còn phụ thuộc replication (sync vs async); failover sang replica async có thể mất giao dịch đã commit.
- **Hiểu lầm thường gặp:** chữ C trong ACID giống chữ C trong CAP. C của CAP là linearizability giữa các node, khác hẳn.
