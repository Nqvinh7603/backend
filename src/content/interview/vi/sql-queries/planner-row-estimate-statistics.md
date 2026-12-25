---
title: "Vì sao rows ước lượng lệch xa thực tế là dấu hiệu quan trọng nhất trong plan? Có nên tắt enable_seqscan không?"
level: mid
access: pro
order: 520
subtopic: query-tuning
tier: extended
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
  wrong:
    - "Ước lượng vẫn sai, chỉ là planner bị ép. Tắt toàn cục còn làm chậm các truy vấn đang cần nested loop."
    - "Planner chọn sai vì ước lượng số dòng sai, không phải vì thiếu index. Thêm index chỉ làm ghi chậm hơn."
    - "`work_mem` dành cho sort và hash. Nested loop chậm vì lặp một triệu lần chứ không phải vì thiếu bộ nhớ."
---

## Trả lời ngắn

Planner chọn index hay quét bảng, kiểu join dựa trên **số dòng ước lượng**. Ước lượng sai thì plan sai: **sửa thống kê**, đừng ép planner bằng `enable_seqscan = off`.

```mermaid
flowchart TD
  S["Thống kê<br/>từ ANALYZE"] --> E["Số dòng ước lượng"]
  E --> P["Chọn plan:<br/>index, kiểu join"]
  E -->|"ước 10, thực 1 triệu"| B["Nested loop<br/>1 triệu vòng"]
  B -->|"sửa"| F["ANALYZE,<br/>CREATE STATISTICS"]
```



**3 ý phải nói:**

1. Plan tốt hay xấu tuỳ ước lượng.
2. Tìm node thấp nhất lệch hơn 10 lần.
3. Sửa thống kê, không tắt seqscan.

## 1. Planner ước lượng từ đâu?

Giống đoán số khách cho tiệc dựa trên sổ ghi chép năm ngoái: sổ cũ hoặc sai thì đặt món sai.

Thống kê do `ANALYZE` (hoặc autovacuum) thu thập: tỉ lệ NULL, số giá trị khác nhau, các giá trị hay gặp nhất, phân bố giá trị.

## 2. Vì sao ước lượng lệch?

| Nguyên nhân | Cách sửa |
|---|---|
| Thống kê cũ sau khi nạp hoặc xoá nhiều | chạy `ANALYZE` |
| Hai cột liên quan nhau (thành phố, quận) | `CREATE STATISTICS ... ON city, district` |
| Phân bố lệch, mẫu không đủ | `ALTER COLUMN ... SET STATISTICS 1000` |

## 3. Tìm chỗ lệch thế nào?

Trong `EXPLAIN ANALYZE`, tìm **node thấp nhất** có `rows` ước lượng lệch **hơn 10 lần** so với thực tế; lỗi ở đó lan lên mọi node phía trên.

## Câu hỏi nối tiếp

- **`enable_seqscan = off` dùng khi nào?** Chỉ trong một session để chẩn đoán; bật toàn cục làm hỏng các truy vấn khác.
- **Hạ `random_page_cost` có phải mẹo?** Không; trên SSD đặt 1.1–1.5 là mô tả đúng phần cứng.
- **Bẫy:** "Planner chọn sai nên phải ép." Thường planner đúng với thông tin nó có; thông tin mới sai.
