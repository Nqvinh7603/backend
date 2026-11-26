---
title: "Gap lock và next-key lock là gì? InnoDB chặn phantom ở REPEATABLE READ thế nào?"
level: mid
access: pro
order: 60
tags: [innodb, gap-lock, next-key-lock, phantom]
posts: [innodb-lock-va-data-locks, transaction-isolation-locking]
related: [innodb-shared-exclusive-intention-locks, database-deadlock-prevention, isolation-levels-read-anomalies]
---

## Trả lời ngắn

Record lock khoá một bản ghi index; gap lock khoá khoảng trống giữa hai bản ghi để không ai INSERT vào đó; next-key lock là record lock cộng gap lock phía trước nó. Ở REPEATABLE READ, các current read (`FOR UPDATE`, `UPDATE`, `DELETE`) theo khoảng dùng next-key lock trên mọi bản ghi quét được, nên transaction khác không chèn được dòng mới vào khoảng đó, tức là không có phantom. READ COMMITTED gần như tắt gap lock.

## Giải thích sâu

Index `age` có các giá trị 10, 20, 30. `SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE` khoá:

- Next-key `(10, 20]` và `(20, 30]`, tức là cả bản ghi 30 nằm sau khoảng, vì InnoDB phải quét tới bản ghi đầu tiên không thoả để biết dừng.
- Kết quả: INSERT `age = 12` hay `age = 28` đều phải chờ.

Đọc `data_locks`: `X,GAP` là gap lock đang giữ; `X,GAP,INSERT_INTENTION` với `WAITING` là một INSERT đang chờ chèn vào khoảng đó. Gap lock không xung đột với gap lock khác (hai transaction cùng giữ được), nhưng chặn insert intention. Mẫu kinh điển gây deadlock: hai transaction cùng `SELECT ... FOR UPDATE` một id chưa tồn tại (cả hai được gap lock), rồi cùng INSERT, mỗi bên chờ gap lock của bên kia.

Kiểm chứng phạm vi khoá: mở hai session, session 1 chạy câu UPDATE trong transaction chưa commit, truy vấn `performance_schema.data_locks` xem `LOCK_TYPE`, `LOCK_MODE`, `LOCK_DATA`; session 2 thử INSERT ở biên khoảng để thấy câu nào bị chặn.

UPDATE trên cột không index ở REPEATABLE READ: quét toàn bộ clustered index và đặt next-key lock lên mọi bản ghi cùng supremum, coi như khoá cả bảng cho đến khi commit.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: điều tra câu UPDATE khoá diện rộng gây deadlock? `EXPLAIN` xem có dùng index không, `SHOW ENGINE INNODB STATUS` xem LATEST DETECTED DEADLOCK, thêm index đúng hoặc chuyển READ COMMITTED.
- Ý Senior: tìm kiếm đẳng thức trên unique index chỉ khoá record, không khoá gap.
- **Hiểu lầm thường gặp:** khoá chỉ đặt trên các dòng thoả điều kiện. InnoDB khoá những gì nó quét, kể cả khoảng trống.
