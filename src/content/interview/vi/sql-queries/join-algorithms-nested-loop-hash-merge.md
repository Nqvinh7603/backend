---
title: "Database có những thuật toán join nào (nested loop, hash, merge), và khi nào dùng cái nào?"
level: mid
access: pro
order: 530
subtopic: query-tuning
tier: extended
tags: [join, query-execution, explain]
posts: [join-algorithm-va-partition, database-erd-join-group-by]
related: [planner-row-estimate-statistics, sql-join-types-inner-left-self, explain-vs-explain-analyze]
quiz:
  question: "Join hai bảng hàng triệu dòng bằng `=`, không có index phù hợp. Planner thường chọn thuật toán nào?"
  options:
    - "Hash join: dựng hash table từ bên nhỏ hơn rồi quét bên kia"
    - "Nested loop: mỗi dòng ngoài quét toàn bộ bảng trong"
    - "Merge join, vì merge join không cần đầu vào đã sắp"
    - "Không join được, phải tạo index trên cột join trước"
  answer: 0
  why: "Hash join hợp join lớn bằng `=`: mỗi bên chỉ đọc một lần. Nested loop chỉ hợp khi bên ngoài ít dòng và bên trong có index; merge join lại cần đầu vào đã sắp."
  wrong:
    - "Không có index thì mỗi dòng ngoài phải quét cả bảng trong: hàng triệu nhân hàng triệu lần so, nên planner tránh."
    - "Merge join cần cả hai đầu vào đã sắp theo cột join. Không có index thì phải sort cả hai bảng trước."
    - "Join không cần index mới chạy được. Hash join chỉ cần đọc mỗi bảng một lần."
---

## Trả lời ngắn

Nested loop tra bảng trong cho từng dòng ngoài. Hash join băm bên nhỏ rồi quét bên lớn. Merge join ghép hai đầu vào đã sắp. Planner chọn theo số dòng ước lượng.

```mermaid
flowchart TD
  Q["Planner ước lượng<br/>số dòng"] -->|"ngoài ít, trong có index"| N["Nested loop"]
  Q -->|"join lớn bằng ="| H["Hash join"]
  Q -->|"hai đầu đã sắp"| M["Merge join"]
```

**3 ý phải nói:**

1. Ngoài ít dòng, trong có index: nested loop.
2. Join lớn bằng `=`: hash join.
3. `Batches > 1`: tràn ra đĩa.

## 1. Nested loop, hash join và merge join đọc dữ liệu ra sao

Lấy 20 đơn mới nhất kèm `order_item`: PostgreSQL tra index của `order_item` cho từng đơn, lặp 20 lần. Đó là nested loop, tốn ít bộ nhớ và chạy được với mọi điều kiện join.

Báo cáo trên cả hai bảng thì tra từng dòng là quá nhiều. Hash join đọc bên nhỏ để dựng hash table trong bộ nhớ, rồi quét bên lớn và dò vào đó. Nó chỉ dùng được với điều kiện `=`.

Merge join cũng cần `=`, và hai đầu vào phải sắp theo cột join. Nó hợp khi index cho sẵn thứ tự đó; phải sort cả hai bảng thì hash join thường rẻ hơn.

## 2. Thiếu index ở foreign key, nested loop quét lại cả bảng

PostgreSQL không tự tạo index cho cột foreign key. Thiếu index trên `order_item.order_id`, mỗi vòng lặp phải quét hết bảng. Xoá đơn cũng chậm, vì phải tìm dòng con để kiểm ràng buộc.

## 3. `Batches: 4` nghĩa là hash table không vừa bộ nhớ

Hash table vượt mức `work_mem` cho phép nên bị chia 4 phần, phần chưa tới lượt ghi ra đĩa. Kiểm ước lượng số dòng trước, rồi chọn ít cột hơn hoặc tăng `work_mem` riêng cho truy vấn đó.

## Câu hỏi nối tiếp

- **Nested loop chạy 1 triệu vòng là do đâu?** Thường do ước lượng số dòng bảng ngoài quá thấp.
- **Sao không tăng `work_mem` toàn cục?** Mỗi node sort hay hash của mỗi connection được dùng chừng đó, dễ hết RAM.
- **Bẫy:** Thấy nested loop là tìm cách tắt. Với vài chục dòng ngoài và index bên trong, nó thường nhanh nhất.
