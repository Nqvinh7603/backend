---
title: "`MERGE` trong Oracle dùng để làm gì? Hai request `MERGE` cùng lúc có an toàn không?"
level: mid
access: pro
order: 740
subtopic: oracle
tags: [oracle, merge, upsert, race-condition]
posts: [database-phan-3, database-phan-2]
related: [sql-find-delete-duplicate-rows, primary-key-vs-unique-key, oracle-isolation-levels-ora-01555]
quiz:
  question: "Hai request cùng `MERGE` một `user_id` chưa có trong bảng, cột này có `UNIQUE`. Điều gì xảy ra?"
  options:
    - "Cả hai cùng thấy chưa có; một câu chèn được, câu kia nhận ORA-00001"
    - "Oracle xếp hàng hai câu, câu sau tự chuyển sang nhánh `UPDATE`"
    - "Cả hai cùng chèn, bảng có hai dòng"
    - "Cả hai bị deadlock và cùng rollback"
  answer: 0
  why: "`MERGE` chọn chèn hay cập nhật theo dữ liệu đã commit lúc câu lệnh bắt đầu. Dòng chưa commit của request kia thì không thấy, nên cả hai cùng đi nhánh chèn. `UNIQUE` chặn câu thứ hai."
  wrong:
    - "Đó là cách `INSERT … ON CONFLICT` của PostgreSQL chạy. `MERGE` đã vào nhánh chèn thì không đổi nhánh."
    - "`UNIQUE` không cho phép. Câu thứ hai đứng chờ câu thứ nhất commit rồi báo lỗi."
    - "Câu thứ hai chỉ chờ câu thứ nhất, không có vòng chờ nên không deadlock."
---

## Trả lời ngắn

`MERGE` là upsert trong một câu: có dòng khớp thì `UPDATE`, chưa có thì `INSERT`. Hai request vẫn có thể cùng chèn, nên cần `UNIQUE` và bắt ORA-00001.

| Lúc | Request A | Request B |
|---|---|---|
| 1 | Chưa có dòng, chèn | |
| 2 | | Không thấy dòng của A, chèn, đứng chờ |
| 3 | `COMMIT` | |
| 4 | | ORA-00001. Chạy lại thì vào `UPDATE` |

**3 ý phải nói:**

1. Một câu thay cho "đọc, rồi chèn hoặc sửa".
2. Cột khoá phải có `UNIQUE`.
3. Bắt lỗi trùng, chạy lại một lần.

## 1. Nạp tiền vào ví bằng một câu `MERGE`

User 42 nạp 50.000 đồng. Ví đã có thì cộng vào số dư, chưa có thì tạo dòng mới với 50.000.

```sql
MERGE INTO wallet_balance b
USING (SELECT ? AS user_id, ? AS amount FROM dual) s
ON (b.user_id = s.user_id)
WHEN MATCHED THEN UPDATE SET b.balance = b.balance + s.amount
WHEN NOT MATCHED THEN INSERT (user_id, balance) VALUES (s.user_id, s.amount);
```

Điều kiện `ON` phải nằm trong ngoặc. Không sửa được cột đang dùng trong `ON` (ORA-38104).

## 2. Bắt ORA-00001 rồi chạy lại `MERGE`

`MERGE` chỉ thấy dữ liệu đã commit lúc nó bắt đầu. Hai request cùng nạp khi ví chưa có thì đều đi nhánh `INSERT`, và `UNIQUE` chặn request đến sau. Spring đổi lỗi đó thành `DuplicateKeyException`:

```java
try {
    balances.add(userId, amount);
} catch (DuplicateKeyException e) {   // ORA-00001
    balances.add(userId, amount);     // dòng đã có, lần này vào nhánh UPDATE
}
```

Trong Oracle, câu lệnh lỗi chỉ huỷ chính nó, transaction vẫn dùng tiếp được. PostgreSQL thì cả transaction hỏng, phải chạy lại từ đầu.

## 3. Nguồn có hai dòng cùng khoá gây ORA-30926

Bảng import có hai dòng cùng `user_id`. Nếu ví đã có, hai dòng nguồn khớp một dòng đích và `MERGE` báo ORA-30926. Nếu ví chưa có, cả hai vào nhánh `INSERT` và ra ORA-00001, chạy lại vẫn lỗi. Gộp nguồn trước bằng `GROUP BY`, hoặc giữ dòng mới nhất bằng `ROW_NUMBER()`.

## Câu hỏi nối tiếp

- **Khác `INSERT … ON CONFLICT` của PostgreSQL?** `ON CONFLICT` dựa vào unique index, nên hai request cùng lúc vẫn ra một dòng, không lỗi. `MERGE` không có bảo đảm đó.
- **Chỉ muốn chèn khi chưa có?** Bỏ nhánh `WHEN MATCHED`; `MERGE` chỉ cần một trong hai nhánh.
- **Bẫy:** Một câu lệnh chỉ bảo đảm làm hết hoặc không làm gì. Request khác vẫn chen vào được, và nếu quên `UNIQUE` thì một user có hai ví.
