---
title: "EXPLAIN và EXPLAIN ANALYZE khác nhau thế nào, và đọc một execution plan ra sao?"
level: junior
access: pro
order: 510
subtopic: query-tuning
tags: [explain, query-execution]
posts: [sql-chay-the-nao-va-execution-plan, database-phan-3]
related: [planner-row-estimate-statistics, covering-index-and-scan-types, slow-query-investigation-sql]
quiz:
  question: "Bạn chạy `EXPLAIN ANALYZE DELETE FROM orders WHERE created_at < '2020-01-01'` trên production. Chuyện gì xảy ra?"
  options:
    - "Chỉ in plan ước lượng, không dòng nào bị xoá"
    - "In plan kèm thời gian thực tế, rồi tự rollback để an toàn"
    - "DELETE chạy thật và xoá dòng, trừ khi tự bọc `BEGIN` ... `ROLLBACK`"
    - "Báo lỗi, vì `EXPLAIN ANALYZE` chỉ dùng được với `SELECT`"
  answer: 2
  why: "`EXPLAIN ANALYZE` chạy thật câu lệnh để đo, nên DELETE xoá thật và không tự rollback. Muốn đo an toàn thì `BEGIN; EXPLAIN ANALYZE ...; ROLLBACK;`; chỉ `EXPLAIN` thường mới không chạy câu lệnh."
  wrong:
    - "Đó là `EXPLAIN` không có `ANALYZE`. Thêm `ANALYZE` thì câu lệnh được chạy thật để đo."
    - "Có thời gian thực tế, nhưng không có rollback tự động nào. Dòng đã xoá là xoá thật."
    - "`EXPLAIN ANALYZE` nhận cả INSERT, UPDATE, DELETE, và chạy thật chúng."
---

## Trả lời ngắn

`EXPLAIN` in kế hoạch database định chạy, với số liệu ước lượng, và không chạy câu lệnh. `EXPLAIN ANALYZE` **chạy thật** rồi in thêm thời gian và số dòng thực tế.

```mermaid
flowchart TD
  S["Câu SQL"] --> P["Planner chọn plan<br/>theo thống kê"]
  P -->|"EXPLAIN"| E["Plan + ước lượng<br/>không chạy"]
  P -->|"EXPLAIN ANALYZE"| A["Chạy thật<br/>time, rows thực tế"]
  A --> C["So rows ước lượng<br/>với thực tế"]
```

**3 ý phải nói:**

1. `EXPLAIN ANALYZE` chạy thật: bọc transaction rồi `ROLLBACK`.
2. Nhân `actual time` với `loops`.
3. Ước lượng lệch xa thực tế: thống kê sai.

## 1. Nhân `actual time` với `loops` khi đọc một node

Plan là một cây, đọc từ node thụt vào sâu nhất ra ngoài. Mỗi node trong PostgreSQL có hai cụm số, cụm đầu là ước lượng, cụm sau chỉ có khi thêm `ANALYZE`:

```text
Index Scan using customer_pkey on customer  (cost=0.43..8.45 rows=1)
                                            (actual time=0.5..0.6 rows=1 loops=37)
```

Nhìn 0,6 ms thì tưởng node này nhanh. Nhưng đó là trung bình một lượt, mà nó chạy 37 lượt, nên tổng khoảng 0,6 × 37 ≈ 22 ms. `cost` là đơn vị tương đối để planner so các plan với nhau, không quy ra mili giây được.

## 2. So `rows` ước lượng với `rows` thực tế

Ở node trên, hai số đều là 1, tức planner đoán đúng. Nếu ước lượng 1 mà thực tế 50.000, planner có thể đã chọn nested loop cho một lượng dữ liệu cần hash join. Khi đó chạy `ANALYZE <bảng>` để cập nhật thống kê rồi xem lại plan.

## 3. `EXPLAIN ANALYZE DELETE` xoá dữ liệu thật

Để đo được, database phải chạy câu lệnh, và nó không tự rollback. Với `UPDATE` hay `DELETE` trong PostgreSQL, bọc lại như sau:

```sql
BEGIN;
EXPLAIN ANALYZE DELETE FROM orders WHERE created_at < '2020-01-01';
ROLLBACK;   -- không có dòng này là xoá thật
```

Các dòng đó bị khoá tới lúc `ROLLBACK`, nên tránh thử câu lớn trên production.

Thêm `BUFFERS` để biết node đọc bao nhiêu page từ cache và bao nhiêu từ ngoài. PostgreSQL 18 trở đi in sẵn.

## Câu hỏi nối tiếp

- **Khi nào chỉ dùng `EXPLAIN`?** Khi câu lệnh chạy quá lâu, hoặc chỉ cần biết có dùng index không.
- **MySQL đọc gì?** Cột `type` (`const` rất tốt, `ALL` là quét cả bảng), `key`, `rows`, `Extra`.
- **Bẫy:** Đọc `cost=8.45` thành 8,45 mili giây rồi đem báo cáo là sai số liệu. Thời gian thật nằm ở `actual time`.
