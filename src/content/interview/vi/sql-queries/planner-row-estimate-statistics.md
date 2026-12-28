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

Planner chọn index và kiểu join theo số dòng ước lượng; ước lượng sai thì dễ chọn plan sai. Hãy sửa thống kê, đừng ép planner bằng `enable_seqscan = off`.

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

## 1. Ước 10 dòng nên planner chọn nested loop

Với 10 dòng ở bảng ngoài, nested loop chỉ tra bảng trong 10 lần, chọn vậy là hợp lý. Tới lúc chạy, bảng ngoài trả về 1 triệu dòng và phép tra đó lặp 1 triệu lần.

Số 10 kia tính từ thống kê do `ANALYZE` hoặc autovacuum thu thập: tỉ lệ `NULL`, số giá trị khác nhau, giá trị hay gặp, phân bố.

## 2. Ba nguyên nhân làm số dòng ước lượng lệch

| Nguyên nhân | Cách sửa |
|---|---|
| Thống kê cũ sau khi nạp hoặc xoá nhiều | chạy `ANALYZE` |
| Hai cột liên quan nhau (thành phố, quận) | `CREATE STATISTICS ... ON city, district` |
| Phân bố lệch, mẫu không đủ | `ALTER COLUMN ... SET STATISTICS 1000` |

Ở dòng thứ hai, planner mặc định coi các cột độc lập và nhân tỉ lệ với nhau. Thành phố chiếm 10% số dòng, một quận của nó chiếm 1%, planner đoán còn 0,1% trong khi thật ra là 1%.

Hai cách sửa cuối cần chạy lại `ANALYZE` mới có tác dụng.

## 3. Đọc plan từ node thấp nhất lên

Chạy `EXPLAIN ANALYZE`, so `rows` ước lượng với `rows` thực tế ở từng node, từ node trong cùng. Node đầu tiên lệch hơn 10 lần là chỗ cần sửa. Các node phía trên tính từ con số đó nên thường lệch theo.

## Câu hỏi nối tiếp

- **`enable_seqscan = off` dùng khi nào?** Trong một session, để chẩn đoán.
- **Có nên hạ `random_page_cost` không?** Nên, nếu chạy trên SSD: 1.1–1.5 sát phần cứng hơn mặc định 4.
- **Bẫy:** Tắt seqscan toàn cục vì một query chậm. Ước lượng vẫn sai, còn query cần quét cả bảng thì chậm đi.
