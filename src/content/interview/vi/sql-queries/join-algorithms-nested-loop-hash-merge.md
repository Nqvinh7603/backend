---
title: "Database có những thuật toán join nào (nested loop, hash, merge), và khi nào dùng cái nào?"
level: mid
access: pro
order: 530
subtopic: query-tuning
tags: [join, query-execution, explain]
posts: [join-algorithm-va-partition, database-erd-join-group-by]
related: [planner-row-estimate-statistics, sql-join-types-inner-left-self, explain-vs-explain-analyze]
quiz:
  question: "Join hai bảng hàng triệu dòng bằng `=`, không có index phù hợp. Planner thường chọn thuật toán nào?"
  options:
    - "Hash join: dựng bảng băm từ bên nhỏ hơn rồi quét bên kia"
    - "Nested loop: mỗi dòng ngoài quét toàn bộ bảng trong"
    - "Merge join, vì merge join không cần đầu vào đã sắp"
    - "Không join được, phải tạo index trên cột join trước"
  answer: 0
  why: "Hash join hợp join lớn bằng `=`: mỗi bên chỉ đọc một lần. Nested loop chỉ hợp khi bên ngoài ít dòng và bên trong có index; merge join lại cần đầu vào đã sắp."
---

## Trả lời ngắn

Có ba thuật toán: **nested loop** (mỗi dòng ngoài tra bảng trong), **hash join** (dựng bảng băm từ bảng nhỏ rồi quét bảng lớn), **merge join** (hai đầu vào đã sắp, đi song song). Planner chọn theo **số dòng ước lượng**.

```mermaid
flowchart TD
  Q["Planner ước lượng<br/>số dòng"] -->|"ngoài ít, trong có index"| N["Nested loop"]
  Q -->|"join lớn bằng ="| H["Hash join"]
  Q -->|"hai đầu đã sắp"| M["Merge join"]
```

**3 ý phải nói:**

1. **Nested loop**: ít dòng + index; **hash**: join lớn bằng `=`; **merge**: đầu vào đã sắp. Chọn theo **số dòng ước lượng**.
2. Cột **FK cần index** cho cả join lẫn xoá dòng cha.
3. **`Batches > 1`** ở node Hash: bảng băm tràn ra đĩa, xem lại `work_mem` và ước lượng; MySQL có hash join từ **8.0.18**.

## 1. So sánh ba thuật toán?

| Tiêu chí | Nested loop | Hash join | Merge join |
|---|---|---|---|
| Chi phí | N × chi phí tra bảng trong | N + M | N + M nếu đã sắp, thêm sort nếu chưa |
| Điều kiện | Bất kỳ (`<`, `LIKE`...) | Chỉ `=` | `=` (và một số range) |
| Bộ nhớ | Ít | Bảng băm cỡ bảng nhỏ | Ít |
| Dòng đầu tiên | Ngay | Sau khi build xong | Sau khi sort |
| Hợp với | OLTP, `LIMIT`, ít dòng | Báo cáo, join lớn | Đầu vào sẵn thứ tự |

## 2. Vì sao cột khoá ngoại cần index?

- **Nested loop** `orders` → `order_item` cần index trên `order_item.order_id`; thiếu nó, mỗi vòng là một lần quét bảng.
- **Xoá dòng cha** phải tìm dòng con để kiểm FK; không index là seq scan mỗi lần xoá.

## 3. `Batches: 4` ở node Hash nghĩa là gì?

Bảng băm **không vừa `work_mem`**, nên PostgreSQL chia hai đầu vào thành 4 phần, ghi ra đĩa tạm rồi xử lý từng phần: chậm hơn nhiều.

- Tăng `work_mem` **cho riêng session/truy vấn đó**.
- Chọn ít cột hơn.
- Sửa ước lượng sai làm planner chọn nhầm bảng để build.

## 4. Thứ tự viết bảng trong `JOIN` có quan trọng?

Với inner join thì **không**: planner tự sắp lại tới `join_collapse_limit = 8` bảng; vượt quá thì giữ thứ tự viết, còn khi số bảng vượt `geqo_threshold` (mặc định 12) thì dùng thuật toán di truyền GEQO. MySQL cũng tự sắp, trừ khi dùng `STRAIGHT_JOIN`. **Outer join** hạn chế việc sắp lại.

## Câu hỏi nối tiếp

- **Nested loop chạy 1 triệu vòng là do đâu?** Ước lượng số dòng bảng ngoài sai.
- **Sao không tăng `work_mem` toàn cục?** Nó tính cho **mỗi** node sort/hash, mỗi connection; tăng toàn cục dễ OOM.
- **Bẫy:** "Nested loop luôn chậm." Với vài chục dòng và có index, nó nhanh nhất.

::::deep[MySQL trước 8.0.18]
Trước 8.0.18, MySQL chỉ có nested loop và biến thể block nested loop (đọc một khối dòng ngoài vào join buffer rồi quét bảng trong một lần cho cả khối). Từ 8.0.18 hash join thay block nested loop cho join bằng `=` không có index. Trong plan PostgreSQL, node `Hash` còn in `Memory Usage` và `Buckets`, đọc được chúng là điểm cộng khi phỏng vấn.
::::
