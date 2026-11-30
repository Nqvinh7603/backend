---
title: "Khi nào bạn chủ động phi chuẩn hoá, và làm sao giữ dữ liệu dư thừa luôn đúng?"
level: senior
access: pro
order: 230
subtopic: schema-patterns
tags: [denormalization, schema-design, performance]
posts: [database-phan-2, bai-tap-sql-e-learning, bai-tap-sql-join-group-by]
related: [database-normalization-1nf-2nf-3nf, join-fan-out-aggregation-wrong-sum, slow-query-investigation-sql]
---

## Trả lời ngắn

**Chỉ khi đã đo được** một đường đọc nóng bị chậm vì join hoặc tổng hợp, và các cách rẻ hơn (index, viết lại query, cache, materialized view) không đủ. Khi đó thêm **dữ liệu dư thừa có chủ đích** (cột đếm, cột tổng, bảng tóm tắt) và **chọn rõ một cơ chế đồng bộ**: cùng transaction, trigger, event bất đồng bộ, hoặc job đối soát.

## 1. Cái gì trông giống phi chuẩn hoá mà không phải?

`order_item.unit_price` trông như bản sao `product.price`, nhưng nó là **một sự thật khác**: giá tại thời điểm mua. **Snapshot lịch sử là đúng chuẩn.**

## 2. Ví dụ thật?

% tiến độ trên trang "My courses":

- Dữ liệu nhỏ: tính `COUNT` bài xong / tổng bài cho 50 khoá mỗi lần mở trang vẫn ổn.
- Bảng tiến độ hàng trăm triệu dòng: lưu sẵn `user_course.completed_lessons` và `course.total_lessons`.

```sql
-- cùng transaction với việc đánh dấu hoàn thành
UPDATE user_course SET completed_lessons = completed_lessons + 1
WHERE user_id = ? AND course_id = ?;   -- nguyên tử, không đọc-sửa-ghi trong Java
```

## 3. Đồng bộ bằng cơ chế nào?

| Cơ chế | Ưu | Nhược |
|---|---|---|
| Cùng transaction | Luôn đúng | Ghi chậm hơn, dòng nóng |
| Trigger | Không quên được | Ẩn logic, khó debug |
| Event/CDC | Không chặn ghi | Eventual consistency |
| Job đối soát | Sửa được lệch | Có cửa sổ sai |

## 4. Cột dư thừa có thể mâu thuẫn không?

Có. `user_course_lesson` lưu cả `course_id` lẫn `lesson_id` có thể ghi lesson của **khoá khác**. Chặn bằng composite FK:

```sql
ALTER TABLE lesson ADD UNIQUE (id, course_id);
ALTER TABLE user_course_lesson
  ADD FOREIGN KEY (lesson_id, course_id) REFERENCES lesson(id, course_id);
```

## Tóm tắt

- Đo trước: `EXPLAIN ANALYZE`, p95, tỉ lệ đọc/ghi.
- Thử index, viết lại query, cache, materialized view trước.
- Snapshot lịch sử không phải phi chuẩn hoá.
- Chọn một cơ chế đồng bộ và có job đối soát.
- Dùng composite FK để cột dư thừa không mâu thuẫn.

## Câu hỏi nối tiếp

- **OLTP và báo cáo khác gì?** OLTP chuẩn hoá để ghi nhanh, nhất quán; báo cáo dùng star schema (bảng fact + dimension) phi chuẩn hoá trong warehouse/columnar store, nạp bằng ETL/CDC.
- **Dấu hiệu senior?** Có job đối soát so giá trị dư thừa với nguồn.
- **Bẫy:** "Chuẩn hoá luôn chậm." Nhiều join trên index tốt vẫn chỉ vài ms; nút thắt thường là thiếu index.
