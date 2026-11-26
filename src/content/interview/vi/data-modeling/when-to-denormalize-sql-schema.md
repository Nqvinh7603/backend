---
title: "Khi nào bạn chủ động phi chuẩn hoá, và làm sao giữ dữ liệu dư thừa luôn đúng?"
level: senior
access: pro
order: 80
tags: [denormalization, schema-design, performance]
posts: [database-phan-2, bai-tap-sql-e-learning, bai-tap-sql-join-group-by]
related: [database-normalization-1nf-2nf-3nf, join-fan-out-aggregation-wrong-sum, slow-query-investigation-sql]
---

## Trả lời ngắn

Chỉ khi đã đo được một đường đọc nóng bị chậm vì join hoặc tổng hợp, và các cách rẻ hơn (index, viết lại query, cache) không đủ. Khi đó tôi thêm dữ liệu dư thừa có chủ đích (cột đếm, cột tổng, bảng tóm tắt) và chọn rõ một cơ chế đồng bộ: cùng transaction, trigger, event bất đồng bộ hoặc job đối soát định kỳ.

## Giải thích sâu

**Không phải phi chuẩn hoá:** `order_item.unit_price` trông giống bản sao `product.price`, nhưng nó là *sự thật khác* — giá tại thời điểm mua. Snapshot lịch sử là đúng chuẩn.

**Ví dụ thật — % tiến độ trên trang "My courses":** tính trực tiếp `COUNT` bài hoàn thành / tổng bài cho 50 khoá mỗi lần mở trang thì ổn với dữ liệu nhỏ. Khi bảng tiến độ hàng trăm triệu dòng, lưu sẵn `user_course.completed_lessons` và `course.total_lessons`, cập nhật trong cùng transaction với việc đánh dấu hoàn thành bằng `UPDATE ... SET completed_lessons = completed_lessons + 1` (nguyên tử, không read-modify-write trong Java).

| Cơ chế đồng bộ | Ưu | Nhược |
|---|---|---|
| Cùng transaction | Luôn đúng | Tăng độ trễ ghi, hotspot dòng |
| Trigger | Không quên được | Ẩn logic, khó debug |
| Event/CDC | Không chặn ghi | Eventual consistency |
| Job đối soát | Sửa được drift | Có cửa sổ sai |

**Cột dư thừa nguy hiểm:** `user_course_lesson` lưu cả `course_id` lẫn `lesson_id` có thể mâu thuẫn (lesson thuộc khoá khác). Chặn bằng composite FK `(lesson_id, course_id) REFERENCES lesson(id, course_id)` với `UNIQUE(id, course_id)` ở `lesson`.

**OLTP vs OLAP:** OLTP chuẩn hoá để ghi nhanh, nhất quán; báo cáo dùng star schema (bảng fact + dimension) phi chuẩn hoá trong warehouse/columnar store, nạp bằng ETL/CDC.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn nói "đo trước": EXPLAIN ANALYZE, p95 latency, tần suất đọc/ghi.
- Cân nhắc materialized view trước khi tự đồng bộ cột.
- Có job đối soát so lại giá trị dư thừa với nguồn là dấu hiệu senior.
- **Hiểu lầm thường gặp:** "chuẩn hoá luôn chậm" — nhiều join trên index tốt vẫn chỉ vài ms; nút thắt thường là thiếu index chứ không phải chuẩn hoá.
