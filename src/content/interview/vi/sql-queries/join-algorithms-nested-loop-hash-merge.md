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

Ba cách join: **nested loop** (mỗi dòng ngoài tra bảng trong), **hash** (băm bảng nhỏ, quét bảng lớn), **merge** (hai bên đã sắp). Planner chọn theo **số dòng ước lượng**.

```mermaid
flowchart TD
  Q["Planner ước lượng<br/>số dòng"] -->|"ngoài ít, trong có index"| N["Nested loop"]
  Q -->|"join lớn bằng ="| H["Hash join"]
  Q -->|"hai đầu đã sắp"| M["Merge join"]
```



**3 ý phải nói:**

1. Ít dòng có index: nested loop.
2. Join lớn bằng `=`: hash.
3. `Batches > 1`: tràn ra đĩa.

## 1. Ba thuật toán khác nhau thế nào?

Giống ghép đôi hai lớp học: gọi từng bạn lớp A rồi tìm trong danh sách lớp B (nested loop); xếp lớp B theo số báo danh vào các ô rồi gọi lớp A (hash); cả hai lớp xếp hàng theo tên rồi đi song song (merge).

| | Nested loop | Hash | Merge |
|---|---|---|---|
| Hợp khi | ít dòng + index | join lớn bằng `=` | hai bên đã sắp |
| Điều kiện | bất kỳ | chỉ `=` | `=` |
| Bộ nhớ | ít | cỡ bảng nhỏ | ít |

## 2. Vì sao cột foreign key cần index?

- Nested loop `orders → order_item` cần index `order_item.order_id`, không có thì mỗi vòng quét cả bảng.
- Xoá dòng cha phải tìm dòng con để kiểm foreign key.

## 3. `Batches: 4` ở node Hash nghĩa là gì?

Hash table **không vừa `work_mem`** nên bị chia 4 phần ghi ra đĩa, chậm hơn nhiều. Sửa: tăng `work_mem` riêng cho truy vấn đó, chọn ít cột hơn, hoặc sửa ước lượng sai.

## Câu hỏi nối tiếp

- **Nested loop chạy 1 triệu vòng là do đâu?** Ước lượng số dòng bảng ngoài sai.
- **Sao không tăng `work_mem` toàn cục?** Nó tính cho mỗi node, mỗi connection; tăng toàn cục dễ hết RAM.
- **Bẫy:** "Nested loop luôn chậm." Với vài chục dòng và có index, nó nhanh nhất.
