---
title: "InnoDB có những loại khoá nào: shared, exclusive, intention lock? SELECT thường có khoá không?"
level: mid
access: pro
order: 210
subtopic: database-locks
tier: extended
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
  wrong:
    - "SELECT thường không xin khoá nên khoá X của A không chặn được nó. B chỉ chờ nếu đọc bằng `FOR UPDATE` hay `FOR SHARE`."
    - "Lock wait timeout chỉ xảy ra sau khi chờ khoá hết thời gian cấu hình. B không xin khoá nào nên không có gì để chờ."
    - "MVCC đưa cho B bản đã commit gần nhất. Thay đổi chưa commit của A thì B không thấy."
---

## Trả lời ngắn

**Shared lock (S)** cho nhiều người cùng đọc, chặn ghi; **exclusive lock (X)** chặn tất cả. **SELECT thường không khoá**: nó đọc bản chụp qua MVCC. **Intention lock** báo "bảng có dòng bị khoá".

```mermaid
flowchart TD
  T["Transaction muốn khoá dòng"] --> I["Lấy IS hoặc IX<br/>trên bảng"]
  I --> R["Lấy S hoặc X<br/>trên bản ghi index"]
  L["LOCK TABLES ... WRITE"] -->|"thấy IX, biết ngay phải chờ"| I
  N["SELECT thường"] -->|"đọc snapshot MVCC"| Z["Không khoá gì"]
```






**3 ý phải nói:**

1. `FOR SHARE` lấy S, `FOR UPDATE` lấy X.
2. SELECT thường không chờ ai.
3. Intention lock là khoá mức bảng.

## 1. S và X hợp nhau thế nào?

Giống phòng đọc thư viện: nhiều người cùng đọc một cuốn được (S), nhưng ai đang sửa sách (X) thì không ai khác được động vào.

| Đang giữ \ Xin | S | X |
|---|---|---|
| S | Được | Chờ |
| X | Chờ | Chờ |

## 2. Khoá đặt lên đâu?

InnoDB khoá trên **bản ghi của index**:

- `WHERE id = ?` theo primary key: khoá đúng một dòng, rẻ nhất.
- Theo cột không index: quét và khoá gần như cả bảng.

## 3. Intention lock để làm gì?

Trước khi khoá dòng, transaction đặt **IS/IX lên bảng**. Ai muốn khoá cả bảng (`LOCK TABLES`) nhìn là biết ngay có người đang giữ dòng, **không phải quét từng dòng**. IS/IX không chặn nhau.

## Câu hỏi nối tiếp

- **Xem khoá ở đâu?** `performance_schema.data_locks` (MySQL 8).
- **ALTER TABLE bị treo vì sao?** Metadata lock chờ một transaction dài đang mở trên bảng.
- **Bẫy:** "SELECT thường đặt shared lock." Với InnoDB, nó không khoá và không bị chặn.
