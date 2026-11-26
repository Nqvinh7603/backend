---
title: "Vì sao rows ước lượng lệch xa thực tế là dấu hiệu quan trọng nhất trong plan? Có nên tắt enable_seqscan không?"
level: mid
access: pro
order: 410
tags: [explain, statistics, query-optimization]
posts: [sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, why-index-not-used-sargable-query, join-algorithms-nested-loop-hash-merge]
---

## Trả lời ngắn

Mọi quyết định của planner — dùng index hay quét bảng, nested loop hay hash join, thứ tự join — đều dựa trên số dòng ước lượng. Nếu ước lượng 10 mà thực tế 1 triệu, planner chọn nested loop chạy 1 triệu vòng thay vì hash join, và query chậm hàng nghìn lần. Sửa nguyên nhân (thống kê) chứ không ép planner bằng `enable_seqscan = off`.

## Giải thích sâu

Planner ước lượng từ `pg_statistic` (thu bởi `ANALYZE`/autovacuum): tỉ lệ NULL, số giá trị khác nhau, most common values, histogram. Các nguyên nhân lệch phổ biến:

- **Thống kê cũ:** vừa bulk load hoặc xoá lớn mà chưa `ANALYZE`.
- **Cột tương quan:** `WHERE city = 'Hà Nội' AND district = 'Ba Đình'` — planner nhân hai xác suất như thể độc lập → ước lượng quá thấp. Sửa: `CREATE STATISTICS s (dependencies, ndistinct) ON city, district FROM address`.
- **Phân bố lệch** vượt quá `default_statistics_target = 100`: tăng cho cột đó `ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000`.
- **Biểu thức/hàm**, `LIKE` phức tạp, giá trị từ CTE materialize hoặc tham số chưa biết: planner dùng hằng số mặc định.

Cách tìm: trong `EXPLAIN ANALYZE`, tìm node *thấp nhất* có `rows` ước lượng lệch > 10 lần so với thực tế; lỗi ở đó lan lên các node trên.

**Về `enable_seqscan = off` và `random_page_cost`:** tắt seqscan toàn cục là chiếc búa tạ — sửa một query nhưng làm hỏng các query cần quét bảng. Chỉ dùng trong session để chẩn đoán ("nếu dùng index thì nhanh hơn không?"). Hạ `random_page_cost` từ mặc định 4 xuống 1.1–1.5 là *hợp lý* khi chạy SSD/NVMe hoặc dữ liệu nằm gọn trong RAM — đó là phản ánh đúng phần cứng, không phải mẹo.

## Mẹo trả lời / Câu hỏi nối tiếp

- MySQL tương đương: `ANALYZE TABLE`, histogram (`ANALYZE TABLE ... UPDATE HISTOGRAM ON col`), `innodb_stats_persistent_sample_pages`.
- Hỏi tiếp: "Plan thay đổi đột ngột ban đêm?" → autoanalyze sau batch job, hoặc dữ liệu vượt ngưỡng.
- `pg_hint_plan` tồn tại nhưng là giải pháp cuối cùng.
- **Hiểu lầm thường gặp:** "planner chọn sai nên phải ép" — thường planner đúng với thông tin nó có; thông tin mới sai.
