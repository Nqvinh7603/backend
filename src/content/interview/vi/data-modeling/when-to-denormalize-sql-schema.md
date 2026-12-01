---
title: "Khi nào bạn chủ động phi chuẩn hoá, và làm sao giữ dữ liệu dư thừa luôn đúng?"
level: senior
access: pro
order: 230
subtopic: schema-patterns
tags: [denormalization, schema-design, performance]
posts: [database-phan-2, bai-tap-sql-e-learning, bai-tap-sql-join-group-by]
related: [database-normalization-1nf-2nf-3nf, join-fan-out-aggregation-wrong-sum, slow-query-investigation-sql]
quiz:
  question: "Trang danh sách đơn có vẻ chậm, team muốn thêm cột `customer_name` vào `orders` để bỏ JOIN. Bước đầu tiên đúng?"
  options:
    - "Thêm cột ngay, vì phi chuẩn hoá luôn nhanh hơn JOIN"
    - "Thêm cột rồi để app tự cập nhật khi tiện, không cần đối soát"
    - "Bỏ khoá ngoại giữa hai bảng để JOIN chạy nhanh hơn"
    - "Đo bằng `EXPLAIN ANALYZE` và p95, thử index, query, cache trước"
  answer: 3
  why: "Phi chuẩn hoá chỉ đáng khi đã đo được JOIN là thủ phạm và cách rẻ hơn không đủ. Thêm dữ liệu dư thừa mà không có cơ chế đồng bộ và đối soát thì sớm muộn sẽ sai."
---

## Trả lời ngắn

**Chỉ khi đã đo được** đường đọc nóng chậm vì join/tổng hợp và các cách rẻ hơn không đủ. Khi đó thêm **dữ liệu dư thừa có chủ đích** và **chọn rõ một cơ chế đồng bộ**.

```mermaid
flowchart TD
  M["Đo: EXPLAIN ANALYZE, p95"] --> C["Thử index, viết lại query,<br/>cache, materialized view"]
  C -->|"vẫn chậm"| D["Thêm cột/bảng dư thừa"]
  D --> S["Chọn một cơ chế đồng bộ"]
  S --> R["Job đối soát"]
```

**3 ý phải nói:**

1. **Đo trước** (`EXPLAIN ANALYZE`, p95, tỉ lệ đọc/ghi), thử index, query, cache, materialized view trước.
2. **Snapshot lịch sử** (giá lúc đặt) không phải phi chuẩn hoá.
3. Chọn **một cơ chế đồng bộ** (cùng transaction, trigger, event/CDC) + **job đối soát**; **composite FK** giữ cột dư thừa không mâu thuẫn.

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

## Câu hỏi nối tiếp

- **OLTP và báo cáo khác gì?** OLTP chuẩn hoá để ghi nhanh, nhất quán; báo cáo dùng star schema (bảng fact + dimension) phi chuẩn hoá trong warehouse/columnar store, nạp bằng ETL/CDC.
- **Dấu hiệu senior?** Có job đối soát so giá trị dư thừa với nguồn.
- **Bẫy:** "Chuẩn hoá luôn chậm." Nhiều join trên index tốt vẫn chỉ vài ms; nút thắt thường là thiếu index.
