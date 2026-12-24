---
status: hidden
title: "Khi nào bạn chủ động denormalize, và làm sao giữ dữ liệu dư thừa luôn đúng?"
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
    - "Thêm cột ngay, vì denormalize luôn nhanh hơn JOIN"
    - "Thêm cột rồi để app tự cập nhật khi tiện, không cần đối soát"
    - "Bỏ foreign key giữa hai bảng để JOIN chạy nhanh hơn"
    - "Đo bằng `EXPLAIN ANALYZE` và p95, thử index, query, cache trước"
  answer: 3
  why: "Denormalize chỉ đáng khi đã đo được JOIN là thủ phạm và cách rẻ hơn không đủ. Thêm dữ liệu dư thừa mà không có cơ chế đồng bộ và đối soát thì sớm muộn sẽ sai."
  wrong:
    - "JOIN có index thường đã đủ nhanh, và chưa đo thì chưa biết trang chậm vì JOIN hay vì chỗ khác."
    - "Dữ liệu dư thừa không có cơ chế đồng bộ và đối soát thì sớm muộn `customer_name` sẽ lệch với bảng gốc."
    - "Foreign key không làm JOIN chậm; JOIN nhanh hay chậm là do index. Bỏ FK chỉ mất bảo vệ toàn vẹn dữ liệu."
---

## Trả lời ngắn

**Chỉ khi đã đo được** trang đọc nhiều chậm vì JOIN, và cách rẻ hơn không đủ. Khi đó thêm **dữ liệu dư thừa có chủ đích** và **chọn rõ một cơ chế đồng bộ**.

```mermaid
flowchart TD
  M["Đo: EXPLAIN ANALYZE, p95"] --> C["Thử index, viết lại query,<br/>cache, materialized view"]
  C -->|"vẫn chậm"| D["Thêm cột/bảng dư thừa"]
  D --> S["Chọn một cơ chế đồng bộ"]
  S --> R["Job đối soát"]
```

**3 ý phải nói:**

1. Đo trước, thử cách rẻ trước.
2. Một cơ chế đồng bộ duy nhất.
3. Có job đối soát.

## 1. Đo gì trước khi denormalize?

Giống ghi sẵn số dư lên bìa sổ tiết kiệm: xem nhanh, nhưng mỗi lần gửi rút phải nhớ sửa bìa, quên là sai.

- `EXPLAIN ANALYZE` và độ trễ p95 của trang chậm.
- Thử index, viết lại query, cache, materialized view trước.
- Chú ý: `order_item.unit_price` (giá lúc mua) là **sự thật lịch sử**, không phải denormalize.

## 2. Ví dụ thật?

% tiến độ trên trang "Khoá học của tôi": bảng tiến độ hàng trăm triệu dòng thì lưu sẵn `user_course.completed_lessons`.

```sql
-- cùng transaction với việc đánh dấu hoàn thành bài học
UPDATE user_course SET completed_lessons = completed_lessons + 1
WHERE user_id = ? AND course_id = ?;
```

## 3. Đồng bộ bằng cơ chế nào?

| Cơ chế | Ưu | Nhược |
|---|---|---|
| cùng transaction | luôn đúng | ghi chậm hơn, dòng nóng |
| trigger | không quên được | logic ẩn, khó debug |
| event/CDC | không chặn ghi | trễ vài giây |

Kèm **job đối soát** so giá trị dư thừa với nguồn và sửa chỗ lệch.

## Câu hỏi nối tiếp

- **Báo cáo thì sao?** Kho phân tích dùng mô hình denormalized (bảng fact + dimension), nạp qua ETL/CDC; OLTP vẫn normalized.
- **Cột dư thừa có thể mâu thuẫn không?** Có; dùng composite foreign key, ví dụ `(lesson_id, course_id)`, để chặn.
- **Bẫy:** "Normalize luôn chậm." Nhiều JOIN trên index tốt vẫn chỉ vài ms; bottleneck thường là thiếu index.
