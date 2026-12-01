---
title: "Các isolation level chặn những hiện tượng nào: dirty read, non-repeatable read, phantom read?"
level: junior
access: free
order: 120
subtopic: acid-isolation
tags: [isolation, anomalies, mysql, postgresql]
posts: [transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [acid-transaction-properties, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
quiz:
  question: "Trong một transaction, bạn đếm `WHERE status = 'NEW'` hai lần và ra 5 rồi 6, vì người khác vừa commit một dòng mới. Đó là hiện tượng gì?"
  options:
    - "Phantom read"
    - "Dirty read"
    - "Non-repeatable read"
    - "Lost update"
  answer: 0
  why: "Phantom là cùng điều kiện nhưng tập dòng đổi vì có dòng mới được commit. Non-repeatable read là cùng một dòng đổi giá trị; dirty read là đọc dữ liệu chưa commit."
---

## Trả lời ngắn

Isolation level quyết định một transaction **thấy được bao nhiêu thay đổi** của transaction khác: mức càng cao càng chặn nhiều hiện tượng đọc sai, đổi lại chạy đồng thời kém hơn. Mặc định: **PostgreSQL là READ COMMITTED**, **MySQL InnoDB là REPEATABLE READ**.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED<br/>có dirty read"] -->|"chặn dirty read"| RC["READ COMMITTED<br/>mặc định PostgreSQL"]
  RC -->|"chặn non-repeatable"| RR["REPEATABLE READ<br/>mặc định InnoDB"]
  RR -->|"chặn mọi hiện tượng"| S["SERIALIZABLE"]
```

**3 ý phải nói:**

1. **Dirty**: đọc dữ liệu chưa commit; **non-repeatable**: cùng một dòng đổi giá trị; **phantom**: cùng điều kiện, tập dòng đổi.
2. Thực tế khác chuẩn: PostgreSQL READ UNCOMMITTED chạy như READ COMMITTED; RR của PG và InnoDB **không có phantom** với đọc snapshot.
3. Đặt isolation **theo transaction** (`@Transactional(isolation = ...)`), đừng `SET SESSION` khi dùng connection pool.

## 1. Ba hiện tượng đọc sai là gì?

- **Dirty read**: đọc dữ liệu transaction khác **chưa commit** (có thể bị rollback).
- **Non-repeatable read**: đọc lại **cùng một dòng** ra giá trị khác, vì transaction khác đã sửa và commit.
- **Phantom read**: chạy lại **cùng điều kiện** thấy thêm hoặc bớt dòng.

```sql
-- T1                                   -- T2
SELECT balance FROM acc WHERE id = 1;  -- 100
                                        UPDATE acc SET balance = 50 WHERE id = 1; COMMIT;
SELECT balance FROM acc WHERE id = 1;  -- 50 ở READ COMMITTED (non-repeatable read)
```

## 2. Mức nào chặn hiện tượng nào?

| Mức | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Có thể | Có thể | Có thể |
| READ COMMITTED | Chặn | Có thể | Có thể |
| REPEATABLE READ | Chặn | Chặn | Chuẩn cho phép; InnoDB và PG chặn với đọc snapshot |
| SERIALIZABLE | Chặn | Chặn | Chặn |

## 3. Thực tế khác chuẩn SQL ở đâu?

- **PostgreSQL** nhận READ UNCOMMITTED nhưng chạy như READ COMMITTED: dirty read không bao giờ xảy ra nhờ MVCC.
- **MySQL** READ UNCOMMITTED thật sự cho dirty read.
- **REPEATABLE READ của PG** là snapshot isolation, không có phantom. **InnoDB** dùng snapshot cho `SELECT` thường và next-key lock cho đọc có khoá (`FOR UPDATE`).

## 4. Đặt isolation level thế nào cho an toàn?

- `SET TRANSACTION ISOLATION LEVEL ...`: MySQL áp cho **transaction kế tiếp**; PG áp cho **transaction hiện tại** (gọi trước câu truy vấn đầu tiên).
- `SET SESSION ...`: áp cho cả session, **nguy hiểm với connection pool** vì connection trả về pool vẫn mang setting đó.
- Spring `@Transactional(isolation = ...)` tự đặt và khôi phục; `Isolation.DEFAULT` nghĩa là dùng mặc định của DB.

## Câu hỏi nối tiếp

- **Vì sao nhiều hệ thống chạy MySQL ở READ COMMITTED?** Ít gap lock hơn, nên ít deadlock hơn.
- **Có nên nâng cả hệ thống lên SERIALIZABLE?** Không. Chọn theo từng nghiệp vụ, kết hợp khoá tường minh ở chỗ cần.
- **Bảng chuẩn còn thiếu gì?** Lost update và write skew, hai lỗi hay gặp nhất trong nghiệp vụ, không có trong bảng.
- **Bẫy:** "REPEATABLE READ thì an toàn với mọi race condition." Lost update và write skew vẫn xảy ra tuỳ DB.
