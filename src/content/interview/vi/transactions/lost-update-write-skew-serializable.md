---
title: "Lost update và write skew là gì? Isolation level nào chặn được và ứng dụng phải retry ra sao?"
level: senior
access: pro
order: 140
subtopic: acid-isolation
tags: [lost-update, write-skew, serializable, retry]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Trả lời ngắn

**Lost update**: hai transaction cùng đọc một giá trị, cùng tính rồi ghi đè, **một cập nhật bị mất**. **Write skew**: hai transaction đọc cùng một tập dữ liệu, **mỗi bên ghi vào dòng khác nhau**, riêng lẻ thì hợp lệ nhưng cộng lại phá bất biến. PostgreSQL REPEATABLE READ chặn lost update, **MySQL REPEATABLE READ thì không**. Write skew chỉ **SERIALIZABLE hoặc khoá tường minh** chặn được.

## 1. Hai lỗi trông thế nào?

- **Lost update**: số dư 500; A và B cùng đọc 500, A ghi 400, B ghi 300. Kết quả 300 thay vì 200.
- **Write skew**: quy tắc "phải còn ít nhất một bác sĩ trực". Hai bác sĩ cùng thấy còn 2 người, cùng xin nghỉ (mỗi người sửa dòng của mình): còn 0.

## 2. Isolation nào chặn được?

| Lỗi | MySQL RR | PostgreSQL RR | SERIALIZABLE |
|---|---|---|---|
| Lost update | Không, ghi đè im lặng | Có, báo lỗi serialization | Có |
| Write skew | Không | Không | Có |

MySQL RR: `UPDATE` là current read, nên đọc snapshot rồi `SET balance = ?` ghi đè im lặng. PostgreSQL RR ném `could not serialize access due to concurrent update`.

## 3. Chống lost update ở mọi DB?

```sql
UPDATE account SET balance = balance - 100
WHERE id = ? AND balance >= 100;      -- cập nhật nguyên tử
```

Hoặc `SELECT ... FOR UPDATE`, hoặc optimistic locking bằng version.

## 4. Chống write skew?

- **Khoá cả tập đã đọc**: `FOR UPDATE` trên các dòng liên quan, hoặc một dòng "điều phối" chung.
- **Ràng buộc ở DB** nếu biểu diễn được.
- **SERIALIZABLE**: PostgreSQL dùng SSI (serializable snapshot isolation), không khoá thêm mà theo dõi phụ thuộc đọc-ghi và huỷ một bên với SQLSTATE `40001`.

## 5. Dùng SERIALIZABLE thì app phải retry ra sao?

- Retry **toàn bộ transaction** khi gặp `40001` (và deadlock `40P01`), giới hạn số lần, backoff ngẫu nhiên.
- Vòng retry **nằm ngoài transaction**: transaction đã huỷ không dùng lại được, phải mở mới và đọc lại.
- Transaction ngắn; khai báo `READ ONLY` khi có thể để giảm huỷ nhầm.
- Tác dụng phụ không lặp được (email, gọi API) để ngoài, hoặc qua outbox.

## Tóm tắt

- Lost update: ghi đè cùng một dòng; write skew: ghi khác dòng, phá bất biến chung.
- MySQL RR không chặn lost update; PostgreSQL RR thì có.
- Write skew cần SERIALIZABLE hoặc khoá tường minh.
- SERIALIZABLE đòi retry ngoài transaction.

## Câu hỏi nối tiếp

- **Retry trong Spring đặt ở đâu?** Bọc ngoài method `@Transactional`, ví dụ `@Retryable` (có sẵn trong Spring Framework 7) ở lớp gọi.
- **Tỉ lệ huỷ cao?** Đo, thu hẹp phạm vi transaction, khoá tường minh cho điểm nóng.
- **Cùng tên isolation, hành vi khác?** Có: luôn nói rõ đang nói về MySQL hay PostgreSQL.
- **Bẫy:** "SERIALIZABLE nghĩa là chạy tuần tự từng transaction." Nó chỉ đảm bảo kết quả tương đương một thứ tự tuần tự nào đó.
