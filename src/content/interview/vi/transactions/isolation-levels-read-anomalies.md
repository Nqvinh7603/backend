---
title: "Các isolation level chặn những hiện tượng nào: dirty read, non-repeatable read, phantom read?"
level: junior
access: free
order: 130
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
  wrong:
    - "Dirty read là đọc dữ liệu chưa commit. Ở đây dòng mới đã được commit rồi."
    - "Non-repeatable read là cùng một dòng đọc lại thấy giá trị đổi. Ở đây là có thêm dòng mới lọt vào điều kiện."
    - "Lost update là hai transaction ghi đè nhau trên cùng một dòng. Ở đây bạn chỉ đọc, không ghi gì."
---

## Trả lời ngắn

**Isolation level** quyết định transaction **thấy bao nhiêu thay đổi** của người khác: càng cao càng ít đọc sai, nhưng chậm hơn. Mặc định: **PostgreSQL READ COMMITTED**, **MySQL REPEATABLE READ**.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED<br/>có dirty read"] -->|"chặn dirty read"| RC["READ COMMITTED<br/>mặc định PostgreSQL"]
  RC -->|"chặn non-repeatable"| RR["REPEATABLE READ<br/>mặc định InnoDB"]
  RR -->|"chặn mọi hiện tượng"| S["SERIALIZABLE"]
```






**3 ý phải nói:**

1. Dirty: đọc dữ liệu chưa commit.
2. Non-repeatable: cùng dòng đọc lại ra giá trị khác.
3. Phantom: cùng điều kiện, số dòng thay đổi.

## 1. Ba kiểu đọc sai là gì?

Giống đọc bảng tin đang có người sửa: lúc thì thấy bản nháp, lúc đọc lại thì chữ đã khác, lúc thì có thêm dòng mới.

- **Dirty read**: thấy dữ liệu người khác **chưa commit** (có thể bị huỷ).
- **Non-repeatable read**: đọc lại **cùng một dòng**, giá trị đã đổi.
- **Phantom read**: đếm lại **cùng điều kiện**, thấy thêm hoặc bớt dòng.

## 2. Mức nào chặn kiểu nào?

| Mức | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Có thể | Có thể | Có thể |
| READ COMMITTED | Chặn | Có thể | Có thể |
| REPEATABLE READ | Chặn | Chặn | Chuẩn cho phép; MySQL, PG chặn |
| SERIALIZABLE | Chặn | Chặn | Chặn |

## 3. Đặt isolation thế nào cho an toàn?

Dùng `@Transactional(isolation = ...)` cho **từng transaction**. Đừng `SET SESSION` khi dùng connection pool: connection trả về pool vẫn mang setting đó.

## Câu hỏi nối tiếp

- **Có nên đặt cả hệ thống SERIALIZABLE?** Không; chọn theo nghiệp vụ, khoá tường minh ở chỗ cần.
- **Bảng chuẩn thiếu lỗi nào?** Lost update và write skew, hai lỗi hay gặp nhất.
- **Bẫy:** "REPEATABLE READ là an toàn với mọi race." Lost update và write skew vẫn có thể xảy ra.
