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

Gap lock khoá khoảng trống giữa hai bản ghi index. Next-key lock khoá bản ghi cùng khoảng trống trước nó. Không ai chèn được nên đọc có khoá không gặp phantom.

```mermaid
flowchart TD
  Q["Index age: 10, 20, 30<br/>age BETWEEN 15 AND 25 FOR UPDATE"] --> K1["next-key (10, 20]"]
  Q --> K2["next-key (20, 30]"]
  K1 --> I1["INSERT age 12: chờ"]
  K2 --> I2["INSERT age 28: chờ"]
```

**3 ý phải nói:**

1. Gap lock chặn `INSERT` vào khoảng trống.
2. InnoDB khoá mọi thứ nó quét.
3. Không index thì gần như khoá cả bảng.

## 1. `BETWEEN 15 AND 25` khoá tới tận bản ghi 30

```sql
-- index age có 10, 20, 30
SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE;
-- khoá (10, 20] và (20, 30]: INSERT 12 hay 28 đều phải chờ
```

InnoDB đi dọc index `age`, gặp 20 thì khoá 20 cùng khoảng trống từ 10. Tới 30 nó mới biết là hết, nên khoá luôn 30 và khoảng trống từ 20. Vì vậy 28 nằm ngoài `WHERE` vẫn phải chờ, còn 5 chèn được ngay.

Phantom là dòng mới hiện ra giữa hai lần đọc. Ở REPEATABLE READ, `SELECT` thường tránh nó bằng snapshot, còn `FOR UPDATE` nhờ các khoá trên.

## 2. Deadlock khi hai transaction cùng khoá một id chưa có

1. A và B cùng `SELECT ... FOR UPDATE` id 100 chưa tồn tại. Cả hai nhận gap lock, vì gap lock không chặn nhau.
2. A `INSERT` id 100, phải chờ gap lock của B.
3. B `INSERT` id 100, phải chờ gap lock của A.

InnoDB phát hiện vòng chờ và rollback một bên. Dùng thẳng `INSERT ... ON DUPLICATE KEY UPDATE` thì tránh được, nhưng vẫn nên chạy lại khi gặp deadlock.

## 3. `UPDATE` theo cột không có index khoá cả bảng

InnoDB phải quét toàn bộ bảng và khoá mọi bản ghi tới khi commit. Sửa một dòng cũng làm mọi lệnh ghi khác phải chờ. Thêm index cho cột trong `WHERE` thì khoá ít đi.

## Câu hỏi nối tiếp

- **Tìm bằng `=` trên unique index có gap lock không?** Dòng đã có thì chỉ khoá bản ghi đó; chưa có thì vẫn là gap lock.
- **Giảm gap lock thế nào?** Thêm index đúng, hoặc chuyển sang READ COMMITTED nếu chấp nhận phantom.
- **Bẫy:** Nhìn `WHERE` mà đoán phần bị khoá thì dễ sai. Phải xem InnoDB quét index nào, dừng ở đâu.
