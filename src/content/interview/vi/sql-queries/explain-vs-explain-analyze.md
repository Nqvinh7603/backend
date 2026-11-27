---
title: "EXPLAIN và EXPLAIN ANALYZE khác nhau thế nào, và đọc một execution plan ra sao?"
level: junior
access: free
order: 400
tags: [explain, query-execution]
posts: [sql-chay-the-nao-va-execution-plan, database-phan-3]
related: [planner-row-estimate-statistics, covering-index-and-scan-types, slow-query-investigation-sql]
---

## Trả lời ngắn

`EXPLAIN` chỉ cho xem kế hoạch mà planner *dự định* chạy, kèm chi phí và số dòng ước lượng, không thực thi câu lệnh. `EXPLAIN ANALYZE` thực sự chạy câu lệnh rồi in thêm thời gian và số dòng *thực tế* của từng node. Vì nó chạy thật, với `UPDATE/DELETE` phải bọc trong transaction rồi `ROLLBACK`.

## Giải thích sâu

Câu SQL đi qua: parser → rewriter → **planner/optimizer** (dùng thống kê để chọn cách scan, thuật toán join, thứ tự join theo chi phí) → executor. Plan là cây; đọc từ node lá trong cùng lên.

```text
Nested Loop  (cost=0.85..120.4 rows=37 width=48) (actual time=0.05..0.9 rows=37 loops=1)
  -> Index Scan using idx_orders_cust on orders o  (cost=0.43..20.1 rows=37 ...) (actual ... rows=37 loops=1)
  -> Index Scan using customer_pkey on customer c  (cost=0.43..8.45 rows=1 width=24)
                                                   (actual time=0.5..0.6 rows=1 loops=37)
```

- `cost=0.43..8.45`: đơn vị chi phí tương đối (không phải ms); số đầu là chi phí đến dòng đầu tiên, số sau là tổng.
- `rows`, `width`: số dòng và byte/dòng ước lượng.
- `actual time=0.5..0.6`: ms đến dòng đầu và dòng cuối, **mỗi lần lặp**.
- `loops=37`: node chạy 37 lần → tổng ≈ 0.6 × 37 ≈ 22 ms, số dòng thật = 1 × 37.

Thêm `BUFFERS` (`EXPLAIN (ANALYZE, BUFFERS)`; từ PostgreSQL 18, `EXPLAIN ANALYZE` tự in phần này) để thấy page đọc từ cache (`shared hit`) hay từ đĩa (`read`) — thường quan trọng hơn thời gian.

**MySQL:** `EXPLAIN` cho dạng bảng; cột `type` từ tốt tới xấu: `system/const` → `eq_ref` → `ref` → `range` → `index` (quét toàn index) → `ALL` (quét toàn bảng). Xem thêm `key`, `rows`, `Extra` (`Using index`, `Using filesort`, `Using temporary`). MySQL 8.0.18+ có `EXPLAIN ANALYZE` và `EXPLAIN FORMAT=TREE`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn nhắc nhân `actual time` với `loops`; đây là lỗi đọc plan phổ biến nhất.
- So `rows` ước lượng với thực tế để phát hiện thống kê sai.
- Dùng công cụ như explain.depesz.com hoặc pev2 để đọc plan dài.
- **Hiểu lầm thường gặp:** `cost` là mili giây — đó là đơn vị trừu tượng, chỉ dùng để so các plan với nhau.
