---
title: "Chọn shard key thế nào, và xử lý truy vấn không đi theo shard key ra sao?"
level: senior
access: pro
order: 1260
tags: [sharding, shard-key, data-modeling]
posts: [sharding-chon-shard-key-va-resharding]
related: [partition-vs-sharding, db-sharding-consistent-hashing-resharding, multi-tenant-database-isolation-models]
---

## Trả lời ngắn

Shard key tốt là thực thể gốc của truy vấn chính, nhiều giá trị khác nhau, phân bố đều, nhỏ và không đổi theo thời gian — ví dụ `user_id` cho đơn hàng: toàn bộ lịch sử đơn của user nằm trên một shard. Truy vấn theo chiều khác (đơn theo `shop_id`) không nên scatter-gather trên API; duy trì một bản sao dữ liệu đánh khoá theo chiều đó (bảng phụ shard theo `shop_id` hoặc index Elasticsearch), cập nhật bất đồng bộ qua outbox/CDC.

## Giải thích sâu

### Tiêu chí

- **Cardinality cao và đều**: tránh `country` (vài giá trị, VN chiếm 90%).
- **Khớp truy vấn nóng**: mỗi request chính chạm đúng một shard.
- **Bất biến**: đổi shard key nghĩa là di chuyển dữ liệu.
- **Không đơn điệu** nếu dùng range: `created_at` dồn mọi ghi vào shard mới nhất.

### Ví dụ thực tế

- **Tin nhắn chat (Discord)**: partition theo `channel_id`, trong partition sắp theo `message_id` (Snowflake, có thời gian), nên lịch sử kênh là một lần đọc tuần tự trên một node. Kênh khổng lồ làm partition quá to, nên thêm bucket thời gian: `(channel_id, bucket)` với bucket là cửa sổ cố định (ví dụ 10 ngày).
- **Thanh toán**: một giao dịch chạm hai tài khoản nên shard theo giao dịch hay tài khoản đều có truy vấn xuyên shard. Hoãn shard lâu nhất có thể; khi buộc phải shard thì chuyển sang bút toán kép: mỗi giao dịch sinh hai `ledger_entry` (nợ, có), mỗi dòng nằm ở shard của `account_id` của nó. Hai lần ghi ở hai shard nên dùng saga/outbox + idempotency key + đối soát.

### Truy vấn chiều phụ

Nguồn sự thật vẫn là bảng shard theo `user_id`. Bản sao theo `shop_id` cập nhật qua outbox/CDC → Kafka, chấp nhận trễ vài giây, có job đối soát. Shop rất lớn cần thêm bucket `(shop_id, tháng)`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Scatter-gather chấp nhận được cho job nội bộ, không cho API p99 thấp (tail latency = shard chậm nhất).
- ID toàn cục: Snowflake/UUIDv7 thay cho auto-increment từng shard.
- Ý Senior: viết danh sách truy vấn và đánh dấu truy vấn nào đi một shard trước khi chốt key.
- **Hiểu lầm thường gặp:** chọn key theo cột có sẵn trong mọi bảng (`created_at`) mà không xét điểm nóng.
