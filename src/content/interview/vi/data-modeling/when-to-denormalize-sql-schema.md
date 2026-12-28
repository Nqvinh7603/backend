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
  why: "Denormalize chỉ đáng khi đã đo được JOIN là nguyên nhân và cách rẻ hơn không đủ. Thêm dữ liệu dư thừa mà không có cơ chế đồng bộ và đối soát thì sớm muộn sẽ sai."
  wrong:
    - "JOIN có index thường đã đủ nhanh, và chưa đo thì chưa biết trang chậm vì JOIN hay vì chỗ khác."
    - "Dữ liệu dư thừa không có cơ chế đồng bộ và đối soát thì sớm muộn `customer_name` sẽ lệch với bảng gốc."
    - "Foreign key không làm JOIN chậm; JOIN nhanh hay chậm là do index. Bỏ FK chỉ mất bảo vệ toàn vẹn dữ liệu."
---

## Trả lời ngắn

Khi đã đo được trang đọc nhiều chậm vì JOIN hay đếm gộp, và cách rẻ hơn không đủ. Lưu thêm bản dư thừa thì chọn rõ một cách giữ nó đúng.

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

## 1. Đo truy vấn trước khi denormalize

Mỗi khoá trên trang "Khoá học của tôi" cần thanh % tiến độ, nên query phải JOIN sang bảng tiến độ rồi `COUNT` số bài đã xong. Bảng đó lên hàng trăm triệu dòng thì trang có thể chậm, nhưng khoan thêm cột. Chạy `EXPLAIN ANALYZE`, xem p95 của trang, rồi thử index, viết lại query, cache, materialized view.

Vẫn chậm thì mới lưu sẵn số đếm vào `user_course.completed_lessons`.

## 2. Cập nhật số đếm trong cùng transaction

```sql
-- cùng transaction với việc đánh dấu hoàn thành bài học
UPDATE user_course SET completed_lessons = completed_lessons + 1
WHERE user_id = ? AND course_id = ?;
```

Hai thao tác chung transaction nên cùng commit hoặc cùng rollback. Chỉ cộng khi lần đánh dấu thật sự đổi trạng thái bài học. Người học bấm "hoàn thành" hai lần mà cộng cả hai thì số đếm đã lệch.

## 3. So sánh transaction, trigger, event và job đối soát

Nên bắt đầu bằng cùng transaction, vì đọc lúc nào cũng đúng. Đổi lại ghi chậm hơn, và nhiều người cùng sửa một dòng thì phải chờ nhau. Tới lúc đó hãy chuyển sang event hoặc CDC, số hiển thị trễ vài giây. Trigger thì không ai quên được, nhưng logic nằm khuất trong DB, khó debug.

Cách nào cũng cần job định kỳ đếm lại từ bảng gốc và sửa chỗ lệch.

## Câu hỏi nối tiếp

- **`order_item.unit_price` có phải denormalize không?** Không. Đó là giá lúc mua, một sự thật lịch sử, nên không sửa theo giá mới.
- **Cột dư thừa có thể mâu thuẫn không?** Có. Composite foreign key như `(lesson_id, course_id)` chặn được.
- **Bẫy:** Đổ lỗi cho JOIN khi chưa đo. JOIN có index tốt thường chỉ vài ms, nên bỏ nó đi trang vẫn chậm mà lại thêm một cột phải giữ cho đúng.
