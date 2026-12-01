---
title: "Gap lock và next-key lock là gì? InnoDB chặn phantom ở REPEATABLE READ thế nào?"
level: mid
access: pro
order: 220
subtopic: database-locks
tags: [innodb, gap-lock, next-key-lock, phantom]
posts: [innodb-lock-va-data-locks, transaction-isolation-locking]
related: [innodb-shared-exclusive-intention-locks, database-deadlock-prevention, isolation-levels-read-anomalies]
quiz:
  question: "InnoDB, REPEATABLE READ, index `age` có 10, 20, 30. A chạy `... WHERE age BETWEEN 15 AND 25 FOR UPDATE`. B `INSERT` dòng `age = 28` thì sao?"
  options:
    - "Chèn ngay, vì 28 nằm ngoài khoảng 15–25"
    - "Chờ, vì A giữ next-key lock (20, 30] để chặn phantom"
    - "Chờ, vì `FOR UPDATE` luôn khoá cả bảng"
    - "Chèn được, và A sẽ thấy dòng 28 ở lần đọc sau"
  answer: 1
  why: "InnoDB quét tới bản ghi đầu tiên không thoả (30) mới dừng, nên đặt next-key lock (10, 20] và (20, 30], chặn INSERT vào cả khoảng đó. Khoá gần như cả bảng chỉ xảy ra khi không có index phù hợp."
---

## Trả lời ngắn

**Record lock** khoá một bản ghi index, **gap lock** khoá **khoảng trống** để không ai INSERT vào, **next-key lock** = record lock + gap phía trước. Ở REPEATABLE READ, đọc có khoá theo khoảng đặt next-key lock lên mọi bản ghi quét được, nên **không có phantom**.

```mermaid
flowchart TD
  Q["Index age: 10, 20, 30<br/>age BETWEEN 15 AND 25 FOR UPDATE"] --> K1["next-key (10, 20]"]
  Q --> K2["next-key (20, 30]"]
  K1 --> I1["INSERT age 12: chờ"]
  K2 --> I2["INSERT age 28: chờ"]
```

**3 ý phải nói:**

1. **Record lock**: một bản ghi; **gap lock**: khoảng trống giữa hai bản ghi; **next-key**: cả hai, chặn INSERT vào khoảng.
2. RR khoá mọi bản ghi **quét được**, cả bản ghi ngoài điều kiện (30 ở ví dụ), nên **không có phantom**; READ COMMITTED gần như tắt gap lock.
3. **Không có index** thì gần như **khoá cả bảng**; hai bên `FOR UPDATE` id chưa có rồi cùng INSERT là **deadlock kinh điển**, dùng `ON DUPLICATE KEY UPDATE`.

## 1. Một câu khoá những gì?

Index `age` có 10, 20, 30:

```sql
SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE;
-- next-key (10, 20] và (20, 30]
-- INSERT age = 12 → chờ;  INSERT age = 28 → chờ
```

Bản ghi 30 nằm ngoài khoảng vẫn bị khoá, vì InnoDB phải **quét tới bản ghi đầu tiên không thoả** mới biết dừng.

## 2. Đọc `data_locks` thế nào?

- **`X,GAP`**: gap lock đang giữ.
- **`X,GAP,INSERT_INTENTION` + `WAITING`**: một INSERT đang chờ chèn vào khoảng đó.

Gap lock **không xung đột với gap lock khác** (hai transaction cùng giữ được), nhưng **chặn insert intention**.

## 3. Mẫu deadlock kinh điển?

1. Hai transaction cùng `SELECT ... FOR UPDATE` một id **chưa tồn tại**: cả hai được gap lock.
2. Cả hai cùng INSERT: mỗi bên chờ gap lock của bên kia.

Sửa: `INSERT ... ON DUPLICATE KEY UPDATE`.

## 4. UPDATE theo cột không index thì sao?

Ở REPEATABLE READ, nó quét toàn bộ clustered index và đặt next-key lock lên **mọi bản ghi** cùng supremum: coi như **khoá cả bảng** tới khi commit.

## Câu hỏi nối tiếp

- **Đẳng thức trên unique index có gap lock không?** Không, chỉ khoá đúng record.
- **Điều tra UPDATE khoá diện rộng gây deadlock?** `EXPLAIN` xem có dùng index; `SHOW ENGINE INNODB STATUS` mục LATEST DETECTED DEADLOCK; thêm index đúng hoặc chuyển READ COMMITTED.
- **Kiểm chứng phạm vi khoá?** Hai session: session 1 chạy UPDATE chưa commit rồi xem `performance_schema.data_locks` (`LOCK_TYPE`, `LOCK_MODE`, `LOCK_DATA`); session 2 thử INSERT ở biên khoảng.
- **Bẫy:** "Khoá chỉ đặt trên các dòng thoả điều kiện." InnoDB khoá những gì nó quét, kể cả khoảng trống.
