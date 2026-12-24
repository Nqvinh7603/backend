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

`EXPLAIN` cho xem **kế hoạch** database định chạy, với số liệu **ước lượng**, không chạy câu lệnh. `EXPLAIN ANALYZE` **chạy thật** rồi in thêm thời gian và số dòng **thực tế**.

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

## 1. Plan là gì?

Giống bản đồ chỉ đường: `EXPLAIN` là lộ trình dự kiến, `EXPLAIN ANALYZE` là chạy thật và bấm giờ từng đoạn. Plan là một cây; đọc **từ node trong cùng ra ngoài**.

## 2. Đọc một node thế nào?

```text
Index Scan using customer_pkey on customer  (cost=0.43..8.45 rows=1)
                                            (actual time=0.5..0.6 rows=1 loops=37)
```

- **`cost`**: đơn vị tương đối để so plan, không phải mili giây.
- **`rows`**: số dòng ước lượng so với thực tế.
- **`loops=37`**: chạy 37 lần, tổng ≈ 0,6 × 37 ≈ 22 ms.

## 3. Đo `UPDATE`/`DELETE` an toàn thế nào?

```sql
BEGIN;
EXPLAIN ANALYZE DELETE FROM orders WHERE created_at < '2020-01-01';
ROLLBACK;   -- không có dòng này là xoá thật
```

Thêm `BUFFERS` để biết dữ liệu đọc từ cache hay từ đĩa (PostgreSQL 18 in sẵn).

## Câu hỏi nối tiếp

- **Lỗi đọc plan phổ biến nhất?** Quên nhân với `loops`.
- **MySQL đọc gì?** Cột `type` (tốt nhất `const`, tệ nhất `ALL`), `key`, `rows`, `Extra`.
- **Bẫy:** "`cost` là mili giây." Đó là đơn vị trừu tượng, chỉ để so các plan.
