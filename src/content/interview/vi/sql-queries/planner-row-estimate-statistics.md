---
title: "Vì sao rows ước lượng lệch xa thực tế là dấu hiệu quan trọng nhất trong plan? Có nên tắt enable_seqscan không?"
level: mid
access: pro
order: 520
subtopic: query-tuning
tags: [explain, statistics, query-optimization]
posts: [sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, why-index-not-used-sargable-query, join-algorithms-nested-loop-hash-merge]
quiz:
  question: "`EXPLAIN ANALYZE` cho thấy một node ước 10 dòng nhưng thực tế 1 triệu, nên planner chọn nested loop. Sửa đúng hướng là gì?"
  options:
    - "`SET enable_nestloop = off` toàn cục để planner bỏ nested loop"
    - "Thêm thật nhiều index để planner có nhiều lựa chọn hơn"
    - "Sửa thống kê: `ANALYZE`, `CREATE STATISTICS` cho cột tương quan"
    - "Tăng `work_mem` để nested loop chạy hoàn toàn trong bộ nhớ"
  answer: 2
  why: "Plan sai vì ước lượng sai, nên sửa gốc là thống kê. Tắt nested loop hay seqscan toàn cục chỉ ép planner, làm hỏng các truy vấn khác vốn đang chạy tốt."
---

## Trả lời ngắn

Mọi quyết định của planner (index hay quét bảng, nested loop hay hash join, thứ tự join) đều dựa trên **số dòng ước lượng**. Ước lượng sai thì plan sai: **sửa thống kê**, đừng ép planner bằng `enable_seqscan = off`.

```mermaid
flowchart TD
  S["Thống kê<br/>từ ANALYZE"] --> E["Số dòng ước lượng"]
  E --> P["Chọn plan:<br/>index, kiểu join"]
  E -->|"ước 10, thực 1 triệu"| B["Nested loop<br/>1 triệu vòng"]
  B -->|"sửa"| F["ANALYZE,<br/>CREATE STATISTICS"]
```

**3 ý phải nói:**

1. Plan tốt hay xấu tuỳ **số dòng ước lượng**; lệch do **thống kê cũ, cột tương quan, phân bố lệch, biểu thức**.
2. Tìm **node thấp nhất lệch hơn 10 lần** giữa `rows` ước lượng và thực tế trong `EXPLAIN ANALYZE`.
3. **Sửa thống kê** (`ANALYZE`, `CREATE STATISTICS`, `SET STATISTICS`), không tắt seqscan toàn cục; chỉnh `random_page_cost` theo phần cứng.

## 1. Planner ước lượng từ đâu?

Từ `pg_statistic`, do `ANALYZE` hoặc autovacuum thu thập:

- **Tỉ lệ NULL** và **số giá trị khác nhau**.
- **Most common values**: các giá trị hay gặp nhất và tần suất.
- **Histogram**: phân bố các giá trị còn lại.

## 2. Vì sao ước lượng lệch?

| Nguyên nhân | Cách sửa |
|---|---|
| Thống kê cũ sau bulk load hoặc xoá lớn | Chạy `ANALYZE` |
| Cột tương quan: `city = 'Hà Nội' AND district = 'Ba Đình'` bị nhân như độc lập | `CREATE STATISTICS s (dependencies, ndistinct) ON city, district FROM address` |
| Phân bố lệch, mẫu mặc định (`default_statistics_target = 100`) không đủ | `ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000` |
| Hàm, `LIKE` phức tạp, tham số chưa biết | Planner dùng hằng số mặc định; viết lại hoặc tách bước |

## 3. Tìm chỗ lệch trong plan thế nào?

Trong `EXPLAIN ANALYZE`, tìm **node thấp nhất** có `rows` ước lượng lệch **hơn 10 lần** so với thực tế. Lỗi ở đó lan lên mọi node phía trên.

## 4. `enable_seqscan = off` và `random_page_cost` thì sao?

- **`enable_seqscan = off` toàn cục** là búa tạ: sửa một câu, hỏng những câu cần quét bảng. Chỉ dùng trong session để chẩn đoán ("nếu dùng index thì có nhanh hơn không?").
- **Hạ `random_page_cost`** từ 4 xuống 1.1–1.5 là **hợp lý** trên SSD/NVMe hoặc khi dữ liệu nằm gọn trong RAM: đó là mô tả đúng phần cứng, không phải mẹo.

## Câu hỏi nối tiếp

- **MySQL có gì tương đương?** `ANALYZE TABLE`, histogram (`ANALYZE TABLE ... UPDATE HISTOGRAM ON col`), `innodb_stats_persistent_sample_pages`.
- **Plan đổi đột ngột lúc nửa đêm?** Autoanalyze chạy sau batch job, hoặc dữ liệu vượt một ngưỡng.
- **Có ép plan bằng hint được không?** `pg_hint_plan` có, nhưng là giải pháp cuối cùng.
- **Bẫy:** "Planner chọn sai nên phải ép." Thường planner đúng với thông tin nó có; thông tin mới sai.
