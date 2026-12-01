---
title: "InnoDB có những loại khoá nào: shared, exclusive, intention lock? SELECT thường có khoá không?"
level: mid
access: free
order: 210
subtopic: database-locks
tags: [innodb, locking, mysql]
posts: [innodb-lock-va-data-locks]
related: [innodb-gap-lock-next-key-lock, database-deadlock-prevention]
quiz:
  question: "InnoDB, REPEATABLE READ: A đã `SELECT ... FOR UPDATE` dòng `id = 1` và chưa commit. B chạy `SELECT * FROM t WHERE id = 1` (không khoá). B thế nào?"
  options:
    - "B chờ tới khi A commit"
    - "B bị lỗi lock wait timeout ngay"
    - "B đọc được giá trị A đang sửa dở"
    - "B đọc ngay từ snapshot MVCC, không chờ khoá"
  answer: 3
  why: "SELECT thường là đọc snapshot qua MVCC, không lấy khoá nên không bị khoá X chặn (trừ ở SERIALIZABLE). Nó cũng không thấy thay đổi chưa commit của A, nên không phải dirty read."
---

## Trả lời ngắn

**Shared lock (S)** cho nhiều transaction cùng đọc và chặn ghi; **exclusive lock (X)** chặn mọi khoá khác. **SELECT thường không khoá gì** vì đọc snapshot qua MVCC; **intention lock** (IS/IX) là khoá mức bảng báo "có dòng đang bị khoá".

```mermaid
flowchart TD
  T["Transaction muốn khoá dòng"] --> I["Lấy IS hoặc IX<br/>trên bảng"]
  I --> R["Lấy S hoặc X<br/>trên bản ghi index"]
  L["LOCK TABLES ... WRITE"] -->|"thấy IX, biết ngay phải chờ"| I
  N["SELECT thường"] -->|"đọc snapshot MVCC"| Z["Không khoá gì"]
```

**3 ý phải nói:**

1. **S** chia sẻ được, **X** độc quyền; **`FOR SHARE`** lấy S, **`FOR UPDATE`/UPDATE/DELETE** lấy X trên **bản ghi index**.
2. **SELECT thường không khoá**: đọc snapshot qua MVCC (trừ ở SERIALIZABLE).
3. **IS/IX** báo có khoá dòng bên trong để `LOCK TABLES` khỏi quét từng dòng; IS/IX không xung đột với nhau, chỉ với khoá bảng S/X.

## 1. S và X tương thích thế nào?

| Đang giữ \ Xin | S | X |
|---|---|---|
| S | Tương thích | Xung đột |
| X | Xung đột | Xung đột |

## 2. Khoá đặt lên đâu?

InnoDB khoá trên **bản ghi index**, không phải "dòng" trừu tượng:

- **`WHERE id = ?` theo khoá chính**: rẻ nhất, khoá đúng một record, không gap lock (tìm unique bằng đẳng thức).
- **Theo index phụ**: khoá bản ghi ở index phụ và bản ghi tương ứng ở clustered index.
- **Theo cột không index**: quét clustered index, khoá mọi bản ghi đã quét, gần như cả bảng.

## 3. Intention lock để làm gì?

Trước khi khoá dòng, transaction lấy **IS/IX trên bảng**. IS/IX không xung đột với nhau, chỉ xung đột với khoá bảng S/X (như `LOCK TABLES ... WRITE`). Nhờ vậy `LOCK TABLES` biết ngay có ai giữ khoá dòng, **không phải quét từng dòng**.

## 4. Khi nào InnoDB khoá cả bảng?

- `LOCK TABLES`.
- Một số DDL qua **metadata lock** (khác với khoá của InnoDB).
- Gián tiếp khi UPDATE không dùng được index.

InnoDB **không có lock escalation** (gộp nhiều khoá dòng thành khoá bảng) như SQL Server; khoá dòng lưu bằng bitmap theo trang nên rất rẻ về bộ nhớ.

## Câu hỏi nối tiếp

- **Xem khoá ở đâu?** `performance_schema.data_locks` và `data_lock_waits` (MySQL 8 trở lên).
- **DDL bị treo vì sao?** Metadata lock chờ một transaction dài đang mở trên bảng đó, và mọi câu sau xếp hàng theo.
- **SERIALIZABLE khác gì?** InnoDB biến SELECT thường thành `FOR SHARE` khi tắt autocommit.
- **Bẫy:** "SELECT thường đặt shared lock." Với InnoDB, nó không chờ ai và không chặn ai.
