---
title: "Gap lock và next-key lock là gì? InnoDB chặn phantom ở REPEATABLE READ thế nào?"
level: mid
access: pro
order: 220
subtopic: database-locks
tier: extended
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
  wrong:
    - "InnoDB khoá theo khoảng index đã quét chứ không theo `WHERE`. Quét dừng ở 30, nên gap (20, 30) bị khoá và 28 nằm trong đó."
    - "Có index thì chỉ các bản ghi và gap đã quét bị khoá. Chèn `age = 5` chẳng hạn vẫn vào ngay."
    - "Gap lock chặn chính lệnh chèn này, để A đọc lại không thấy thêm dòng phantom."
---

## Trả lời ngắn

**Gap lock** khoá **khoảng trống giữa hai bản ghi** để không ai chèn vào; **next-key lock** = khoá bản ghi + khoảng trống trước nó. Nhờ vậy REPEATABLE READ **không có phantom**.

```mermaid
flowchart TD
  Q["Index age: 10, 20, 30<br/>age BETWEEN 15 AND 25 FOR UPDATE"] --> K1["next-key (10, 20]"]
  Q --> K2["next-key (20, 30]"]
  K1 --> I1["INSERT age 12: chờ"]
  K2 --> I2["INSERT age 28: chờ"]
```






**3 ý phải nói:**

1. Gap lock chặn INSERT vào khoảng.
2. InnoDB khoá mọi thứ nó **quét**.
3. Không index thì gần như khoá cả bảng.

## 1. Một câu khoá những gì?

Giống giữ chỗ trên ghế dài: không chỉ giữ người đang ngồi mà giữ luôn khoảng trống bên cạnh để không ai chen vào.

```sql
-- index age có 10, 20, 30
SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE;
-- khoá (10, 20] và (20, 30]: INSERT 12 hay 28 đều phải chờ
```

Bản ghi 30 nằm ngoài khoảng vẫn bị khoá, vì InnoDB phải quét tới nó mới biết dừng.

## 2. Deadlock kinh điển với gap lock?

1. Hai transaction cùng `SELECT ... FOR UPDATE` một id **chưa tồn tại**: cả hai được gap lock.
2. Cả hai cùng INSERT: mỗi bên chờ bên kia.

Sửa: dùng `INSERT ... ON DUPLICATE KEY UPDATE`.

## 3. UPDATE theo cột không có index?

InnoDB quét cả bảng và khoá **mọi bản ghi**: coi như **khoá cả bảng** tới khi commit.

## Câu hỏi nối tiếp

- **Tìm bằng đẳng thức trên unique index có gap lock không?** Dòng có tồn tại thì không, chỉ khoá đúng bản ghi; dòng chưa có thì vẫn là gap lock.
- **Bớt gap lock thế nào?** Chuyển sang READ COMMITTED, thêm index đúng.
- **Bẫy:** "Chỉ dòng thoả điều kiện mới bị khoá." InnoDB khoá cả những gì nó quét qua.
