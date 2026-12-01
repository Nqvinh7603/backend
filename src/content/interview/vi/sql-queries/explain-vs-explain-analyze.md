---
title: "EXPLAIN và EXPLAIN ANALYZE khác nhau thế nào, và đọc một execution plan ra sao?"
level: junior
access: free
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
---

## Trả lời ngắn

`EXPLAIN` cho xem kế hoạch planner **dự định** chạy, với chi phí và số dòng **ước lượng**, không chạy câu lệnh. `EXPLAIN ANALYZE` **chạy thật** rồi in thêm thời gian và số dòng **thực tế** của từng node.

```mermaid
flowchart TD
  S["Câu SQL"] --> P["Planner chọn plan<br/>theo thống kê"]
  P -->|"EXPLAIN"| E["Plan + ước lượng<br/>không chạy"]
  P -->|"EXPLAIN ANALYZE"| A["Chạy thật<br/>time, rows thực tế"]
  A --> C["So rows ước lượng<br/>với thực tế"]
```

**3 ý phải nói:**

1. **`EXPLAIN`** = ước lượng; **`EXPLAIN ANALYZE`** = chạy thật, nên `UPDATE/DELETE` phải **bọc transaction rồi `ROLLBACK`**.
2. Nhân **`actual time` với `loops`**; `rows` ước lượng lệch xa thực tế thường do **thống kê sai**.
3. Thêm **`BUFFERS`** để biết dữ liệu đến từ cache (hit) hay đọc đĩa.

## 1. Plan từ đâu ra?

Câu SQL đi qua: parser → rewriter → **planner** (dùng thống kê chọn cách scan, thuật toán và thứ tự join theo chi phí) → executor. Plan là một cây; đọc **từ node lá trong cùng lên**.

## 2. Đọc một node thế nào?

```text
Nested Loop  (cost=0.85..120.4 rows=37 width=48) (actual time=0.05..0.9 rows=37 loops=1)
  -> Index Scan using customer_pkey on customer c  (cost=0.43..8.45 rows=1 width=24)
                                                   (actual time=0.5..0.6 rows=1 loops=37)
```

- **`cost=0.43..8.45`**: đơn vị tương đối, không phải ms; số đầu là tới dòng đầu, số sau là tổng.
- **`rows`, `width`**: số dòng và byte mỗi dòng ước lượng.
- **`actual time=0.5..0.6`**: ms tới dòng đầu và dòng cuối, **cho mỗi lần lặp**.
- **`loops=37`**: chạy 37 lần, nên tổng ≈ 0,6 × 37 ≈ 22 ms.

## 3. Thêm `BUFFERS` để làm gì?

`EXPLAIN (ANALYZE, BUFFERS)` cho thấy page đọc từ cache (`shared hit`) hay từ đĩa (`read`), thường quan trọng hơn thời gian. Từ **PostgreSQL 18**, `EXPLAIN ANALYZE` tự in phần này.

## 4. MySQL thì đọc gì?

| Cột | Ý nghĩa |
|---|---|
| `type` | Tốt → xấu: `system/const` → `eq_ref` → `ref` → `range` → `index` → `ALL` |
| `key`, `rows` | Index dùng và số dòng ước lượng |
| `Extra` | `Using index`, `Using filesort`, `Using temporary` |

MySQL 8.0.18+ có `EXPLAIN ANALYZE` và `EXPLAIN FORMAT=TREE`.

## Câu hỏi nối tiếp

- **Lỗi đọc plan phổ biến nhất?** Quên nhân với `loops`.
- **Plan dài thì đọc sao?** Dùng explain.depesz.com hoặc pev2.
- **Bẫy:** "`cost` là mili giây." Đó là đơn vị trừu tượng, chỉ để so các plan với nhau.
