---
title: "Database có những thuật toán join nào (nested loop, hash, merge), và khi nào dùng cái nào?"
level: mid
access: pro
order: 500
tags: [join, query-execution, explain]
posts: [join-algorithm-va-partition, database-erd-join-group-by]
related: [planner-row-estimate-statistics, sql-join-types-inner-left-self, explain-vs-explain-analyze]
---

## Trả lời ngắn

Ba thuật toán chính: **nested loop** (mỗi dòng bảng ngoài tra bảng trong, lý tưởng khi bảng ngoài nhỏ và bảng trong có index trên cột join), **hash join** (dựng bảng băm từ bảng nhỏ hơn rồi quét bảng lớn, tốt cho join lớn bằng `=` không có index), **merge join** (hai đầu vào đã sắp xếp, đi song song, tốt khi cả hai đã có thứ tự từ index). Planner chọn theo số dòng ước lượng.

## Giải thích sâu

| | Nested loop | Hash join | Merge join |
|---|---|---|---|
| Chi phí | O(N × chi phí tra trong) | O(N + M) | O(N + M) nếu đã sắp, thêm sort nếu chưa |
| Điều kiện | Bất kỳ (`<`, `LIKE`...) | Chỉ `=` | `=` (và một số range) |
| Bộ nhớ | Ít | Bảng băm cỡ bảng nhỏ | Ít |
| Trả dòng đầu | Ngay | Sau khi build xong | Sau sort |
| Hợp với | OLTP, `LIMIT`, ít dòng | Báo cáo, join lớn | Đầu vào có sẵn thứ tự |

**Vì sao cột FK cần index:** nested loop với `orders` (ngoài) → `order_item` (trong) cần index trên `order_item.order_id`; thiếu nó, mỗi vòng là một lần quét bảng. Ngoài ra, xoá dòng cha phải tìm dòng con để kiểm tra FK — không có index là seq scan mỗi lần xoá.

**`Batches: 4` ở node Hash:** bảng băm không vừa `work_mem`, nên PostgreSQL chia cả hai đầu vào thành 4 phần ghi ra đĩa tạm rồi xử lý từng phần — chậm hơn nhiều. Xử lý: tăng `work_mem` cho session/query đó, giảm cột chọn, hoặc sửa ước lượng sai làm planner chọn bảng build không đúng.

**Thứ tự viết bảng trong JOIN:** với inner join, không ảnh hưởng — planner tự sắp lại đến `join_collapse_limit = 8` bảng (vượt quá thì dùng thuật toán di truyền GEQO hoặc giữ thứ tự viết). MySQL tương tự, trừ khi dùng `STRAIGHT_JOIN`. Outer join hạn chế việc sắp lại.

MySQL 8.0.18+ mới có hash join; trước đó chỉ có nested loop (kèm block nested loop).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Nested loop chạy 1 triệu vòng thì do đâu?" → ước lượng bảng ngoài sai.
- Nhắc `work_mem` là theo *mỗi* node sort/hash, mỗi connection — tăng toàn cục dễ OOM.
- Đọc được `Hash Join`, `Hash`, `Batches`, `Memory Usage` trong plan là điểm cộng.
- **Hiểu lầm thường gặp:** "nested loop luôn chậm" — với vài chục dòng và index, đó là lựa chọn nhanh nhất.
