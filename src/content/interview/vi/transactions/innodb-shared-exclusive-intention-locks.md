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

Khoá shared (S) cho nhiều người cùng đọc, khoá exclusive (X) chỉ một người giữ. SELECT thường đọc snapshot MVCC. Intention lock báo bảng đang có dòng bị khoá.

```mermaid
flowchart TD
  T["Transaction muốn khoá dòng"] --> I["Lấy IS hoặc IX<br/>trên bảng"]
  I --> R["Lấy S hoặc X<br/>trên bản ghi index"]
  L["LOCK TABLES ... WRITE"] -->|"thấy IX, biết ngay phải chờ"| I
  N["SELECT thường"] -->|"đọc snapshot MVCC"| Z["Không khoá gì"]
```

**3 ý phải nói:**

1. `FOR SHARE` lấy S, `FOR UPDATE` lấy X.
2. SELECT thường không khoá, không chờ.
3. Intention lock là khoá mức bảng.

## 1. Khoá S dùng chung được, khoá X thì không

Transaction A chạy `SELECT ... FOR SHARE` trên dòng 1. B cũng `FOR SHARE` dòng đó và được ngay, vì hai khoá S đi được với nhau. C muốn `UPDATE` dòng 1 thì cần khoá X, nên phải chờ cả A và B kết thúc. Khi đã có người giữ X thì ai xin S hay X đều chờ.

SELECT thường không xin khoá nào, nên dòng đang bị giữ X vẫn đọc được bản đã commit. Ngoại lệ là mức SERIALIZABLE: trong một transaction, InnoDB coi SELECT thường như `FOR SHARE`.

## 2. InnoDB khoá bản ghi index, thiếu index thì khoá gần cả bảng

`WHERE id = 1` theo primary key chỉ khoá một bản ghi. Lọc theo cột không có index thì InnoDB phải quét bảng, và ở REPEATABLE READ nó khoá mọi bản ghi đã quét qua. Một câu `UPDATE` sửa một dòng cũng chặn gần hết lệnh ghi khác.

## 3. IS và IX báo trước cho lệnh khoá cả bảng

Trước khi khoá dòng, transaction đặt IS (sắp lấy S) hoặc IX (sắp lấy X) lên bảng. Lệnh cần khoá cả bảng nhìn vào đó là biết phải chờ, khỏi dò từng dòng. IS và IX không chặn nhau, nên hai transaction sửa hai dòng khác nhau vẫn chạy song song.

## Câu hỏi nối tiếp

- **Xem khoá ở đâu?** `performance_schema.data_locks` (MySQL 8 trở lên).
- **Vì sao `ALTER TABLE` bị treo?** Nó chờ metadata lock mà một transaction đang mở trên bảng còn giữ.
- **Bẫy:** Tưởng SELECT thường lấy khoá S nên đọc rồi sửa là an toàn. Dòng vừa đọc không hề được khoá, người khác vẫn sửa được.
