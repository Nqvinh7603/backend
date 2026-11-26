---
title: "InnoDB có những loại khoá nào: shared, exclusive, intention lock? SELECT thường có khoá không?"
level: junior
access: free
order: 50
tags: [innodb, locking, mysql]
posts: [innodb-lock-va-data-locks]
related: [innodb-gap-lock-next-key-lock, database-deadlock-prevention]
---

## Trả lời ngắn

Shared lock (S) cho phép nhiều transaction cùng đọc và chặn ghi; exclusive lock (X) chặn cả S lẫn X của người khác. `SELECT ... FOR SHARE` lấy S, `SELECT ... FOR UPDATE`/`UPDATE`/`DELETE` lấy X trên bản ghi index. SELECT thường không khoá gì: nó đọc snapshot qua MVCC (trừ ở SERIALIZABLE). Intention lock (IS/IX) là khoá mức bảng báo hiệu "trong bảng có dòng đang bị khoá", để khoá bảng không phải quét từng dòng.

## Giải thích sâu

| | S | X |
|---|---|---|
| S | Tương thích | Xung đột |
| X | Xung đột | Xung đột |

InnoDB khoá trên bản ghi index, không phải trên "dòng" trừu tượng. Vì vậy:

- `UPDATE ... WHERE id = ?` theo khoá chính là kiểu khoá rẻ nhất: đi thẳng tới một bản ghi trong clustered index, khoá đúng một record, không gap lock (vì là tìm kiếm unique bằng đẳng thức).
- UPDATE theo index phụ khoá bản ghi ở index phụ và bản ghi tương ứng ở clustered index.
- UPDATE theo cột không có index phải quét clustered index và khoá mọi bản ghi đã quét, gần như khoá cả bảng.

Intention lock: trước khi khoá dòng, transaction lấy IS/IX trên bảng. IS/IX không xung đột với nhau, chỉ xung đột với khoá bảng S/X (ví dụ `LOCK TABLES ... WRITE`), nên `LOCK TABLES` biết ngay có ai đang giữ khoá dòng hay không.

Khi nào InnoDB khoá cả bảng: `LOCK TABLES`, một số DDL (metadata lock, khác với InnoDB lock), hoặc gián tiếp khi UPDATE không dùng được index. InnoDB không có lock escalation như SQL Server (gộp nhiều khoá dòng thành khoá bảng); khoá dòng lưu theo bitmap mỗi trang nên rất rẻ về bộ nhớ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: xem khoá ở đâu? `performance_schema.data_locks` và `data_lock_waits` (MySQL 8).
- Ý Senior: metadata lock từ DDL có thể chặn cả bảng khi có transaction dài đang mở trên bảng đó.
- **Hiểu lầm thường gặp:** SELECT thường đặt shared lock như database dùng khoá thuần. Với InnoDB, nó không chờ ai và không chặn ai.
