---
title: "EXPLAIN và EXPLAIN ANALYZE khác nhau thế nào, và đọc một execution plan ra sao?"
level: junior
access: free
order: 510
subtopic: query-tuning
tags: [explain, query-execution]
posts: [sql-chay-the-nao-va-execution-plan, database-phan-3]
related: [planner-row-estimate-statistics, covering-index-and-scan-types, slow-query-investigation-sql]
---

## Trả lời ngắn

`EXPLAIN` cho xem kế hoạch planner **dự định** chạy, với chi phí và số dòng **ước lượng**, không chạy câu lệnh. `EXPLAIN ANALYZE` **chạy thật** rồi in thêm thời gian và số dòng **thực tế** của từng node. Vì chạy thật, với `UPDATE/DELETE` phải bọc trong transaction rồi `ROLLBACK`.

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

## Tóm tắt

- `EXPLAIN` = ước lượng; `EXPLAIN ANALYZE` = chạy thật.
- Ghi dữ liệu: bọc transaction rồi `ROLLBACK`.
- Nhân `actual time` với `loops`.
- So `rows` ước lượng với thực tế để bắt thống kê sai.
- `BUFFERS` cho biết cache hit hay đọc đĩa.

## Câu hỏi nối tiếp

- **Lỗi đọc plan phổ biến nhất?** Quên nhân với `loops`.
- **Plan dài thì đọc sao?** Dùng explain.depesz.com hoặc pev2.
- **Bẫy:** "`cost` là mili giây." Đó là đơn vị trừu tượng, chỉ để so các plan với nhau.
