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

Isolation level quyết định transaction thấy thay đổi của người khác tới đâu. PostgreSQL mặc định READ COMMITTED, InnoDB mặc định REPEATABLE READ.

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

## 1. Ba kiểu đọc sai khi hai transaction chạy song song

Transaction B trừ 200 từ tài khoản đang có 500 nhưng chưa commit, vậy mà A đã đọc ra 300. Nếu B rollback, A vừa dùng một số dư chưa từng tồn tại. Đó là dirty read.

Nếu A đọc thấy 500, B commit, rồi A đọc lại đúng dòng đó ra 300 thì là non-repeatable read. Còn phantom read xảy ra trên một tập dòng. A đếm `WHERE status = 'NEW'` được 5, B thêm một đơn rồi commit, A đếm lại ra 6.

## 2. Mức isolation nào chặn hiện tượng nào

| Mức | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Có thể | Có thể | Có thể |
| READ COMMITTED | Chặn | Có thể | Có thể |
| REPEATABLE READ | Chặn | Chặn | Chuẩn cho phép; MySQL, PG chặn |
| SERIALIZABLE | Chặn | Chặn | Chặn |

Riêng PostgreSQL không có dirty read ở mức nào cả: khai READ UNCOMMITTED thì nó chạy như READ COMMITTED.

## 3. Đặt isolation cho từng transaction, tránh `SET SESSION`

Báo cáo cần hai câu SELECT khớp số nhau thì khai `@Transactional(isolation = Isolation.REPEATABLE_READ)` trên đúng method đó. Transaction xong, Spring trả connection về mức cũ. Nếu tự chạy `SET SESSION`, connection về pool vẫn mang mức mới và request sau mượn trúng sẽ chạy sai mức.

## Câu hỏi nối tiếp

- **Có nên đặt cả hệ thống SERIALIZABLE?** Không; transaction sẽ chờ nhau hoặc bị huỷ nhiều hơn. Chỉ dùng ở nghiệp vụ cần.
- **Bảng chuẩn thiếu lỗi nào?** Lost update và write skew, hai lỗi hay gặp khi code đọc rồi mới ghi.
- **Bẫy:** REPEATABLE READ chưa chống hết race. Write skew vẫn lọt; lost update vẫn xảy ra trên InnoDB, còn PostgreSQL báo lỗi buộc bạn chạy lại transaction.
