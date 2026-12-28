---
title: "Chọn shard key thế nào, và xử lý truy vấn không đi theo shard key ra sao?"
level: senior
access: max
order: 630
subtopic: partition-sharding
tags: [sharding, shard-key, data-modeling]
posts: [sharding-chon-shard-key-va-resharding]
related: [partition-vs-sharding, db-sharding-consistent-hashing-resharding, multi-tenant-database-isolation-models]
quiz:
  question: "Đơn hàng shard theo `user_id`. Màn hình người bán cần xem đơn theo `seller_id` với lưu lượng lớn. Cách hợp lý?"
  options:
    - "Scatter-gather mọi shard trong mỗi request API của người bán"
    - "Đổi shard key sang `created_at` để cả hai chiều đều phân bố đều"
    - "Bản sao đơn hàng đánh khoá theo `seller_id`, cập nhật bất đồng bộ qua outbox/CDC"
    - "JOIN giữa các shard trong một transaction phân tán mỗi lần xem"
  answer: 2
  why: "Chiều truy vấn thứ hai nên có bản sao riêng đánh khoá theo chiều đó. Scatter-gather trên đường nóng tốn mọi shard; `created_at` đơn điệu nên dồn ghi vào một shard."
  wrong:
    - "Hỏi mọi shard cho mỗi request thì tải nhân theo số shard, và độ trễ bằng shard chậm nhất."
    - "`created_at` tăng đơn điệu nên mọi lệnh ghi mới dồn vào một shard, và cả hai màn hình đều không lọc theo nó."
    - "JOIN xuyên shard trong transaction phân tán vừa chậm vừa dễ lỗi, không chịu nổi lưu lượng lớn."
---

## Trả lời ngắn

Chọn cột mà truy vấn chính luôn có, giá trị đều, không đổi, như `user_id` cho đơn hàng. Truy vấn theo cột khác thì đọc bản sao đánh khoá theo cột đó.

```mermaid
flowchart TD
  O["orders<br/>shard theo user_id"] -->|"outbox / CDC"| S["orders_by_seller<br/>shard theo seller_id"]
  U["Đơn của user"] --> O
  SH["Đơn của người bán"] --> S
```

**3 ý phải nói:**

1. Key đều, không đổi, khớp truy vấn nóng.
2. Chiều khác dùng bản sao.
3. Tránh key tăng dần theo thời gian.

## 1. So sánh shard key cho bảng `orders`

Màn hình "Đơn của tôi" chạy `WHERE user_id = 42`. Shard theo `user_id` thì câu này vào đúng một shard, và hàng triệu user rải khá đều.

`country` không hợp: một nước chiếm 90% đơn là một shard gánh 90% tải. `created_at` cũng không hợp vì đơn mới luôn mang giờ lớn nhất, chia theo khoảng thì mọi lệnh ghi dồn vào shard cuối.

Cột hay đổi giá trị cũng loại, vì đổi key là phải chuyển dòng sang máy khác.

## 2. Truy vấn theo `seller_id` khi shard theo `user_id`

Đơn của một người bán nằm rải khắp các shard. Hỏi hết mọi shard rồi gộp lại (scatter-gather) thì request chậm bằng shard chậm nhất, chỉ hợp job nội bộ.

Với API đông người gọi, nên giữ thêm bảng `orders_by_seller`, shard theo `seller_id` và cập nhật qua outbox hoặc CDC. Đổi lại là trễ vài giây và thêm một job đối soát. Bảng theo `user_id` vẫn là nguồn sự thật.

## 3. Thêm bucket thời gian vào shard key

Tin nhắn shard theo `channel_id` nên mở kênh chỉ chạm một shard. Kênh khổng lồ thì thêm bucket thời gian vào key, thành `(channel_id, bucket)` để rải tin ra nhiều shard.

## Câu hỏi nối tiếp

- **ID toàn cục sinh thế nào?** Snowflake hoặc UUIDv7, vì auto-increment của từng shard sẽ trùng nhau.
- **Thanh toán chạm hai tài khoản ở hai shard?** Hoãn shard càng lâu càng tốt; buộc phải làm thì saga, khoá idempotency và đối soát.
- **Bẫy:** Chọn `created_at` vì bảng nào cũng có sẵn. Thêm bao nhiêu máy thì lệnh ghi hôm nay vẫn dồn vào một máy.
