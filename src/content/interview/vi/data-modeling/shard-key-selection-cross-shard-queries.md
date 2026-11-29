---
title: "Chọn shard key thế nào, và xử lý truy vấn không đi theo shard key ra sao?"
level: senior
access: pro
order: 630
subtopic: partition-sharding
tags: [sharding, shard-key, data-modeling]
posts: [sharding-chon-shard-key-va-resharding]
related: [partition-vs-sharding, db-sharding-consistent-hashing-resharding, multi-tenant-database-isolation-models]
---

## Trả lời ngắn

Shard key tốt là **thực thể gốc của truy vấn chính**, nhiều giá trị khác nhau, **phân bố đều**, nhỏ và **không đổi theo thời gian**: ví dụ `user_id` cho đơn hàng, cả lịch sử đơn của một user nằm trên một shard. Truy vấn theo **chiều khác** (đơn theo `shop_id`) không nên scatter-gather trên API: duy trì **bản sao đánh khoá theo chiều đó**, cập nhật bất đồng bộ qua outbox/CDC.

## 1. Tiêu chí chọn shard key?

- **Cardinality cao và đều**: tránh `country` (vài giá trị, VN chiếm 90%).
- **Khớp truy vấn nóng**: mỗi request chính chạm **đúng một shard**.
- **Bất biến**: đổi shard key nghĩa là di chuyển dữ liệu.
- **Không đơn điệu** nếu chia theo range: `created_at` dồn mọi ghi vào shard mới nhất.

## 2. Tin nhắn chat chia thế nào?

Theo **`channel_id`**, trong partition sắp theo `message_id` (Snowflake, có thời gian): lịch sử kênh là **một lần đọc tuần tự** trên một node. Kênh khổng lồ làm partition quá to, nên thêm **bucket thời gian**: `(channel_id, bucket)`, bucket là cửa sổ cố định (ví dụ 10 ngày).

## 3. Thanh toán thì khó ở đâu?

Một giao dịch chạm **hai tài khoản**, nên shard theo giao dịch hay theo tài khoản đều có truy vấn xuyên shard.

- **Hoãn shard lâu nhất có thể.**
- Khi buộc phải shard: **bút toán kép**, mỗi giao dịch sinh hai `ledger_entry` (nợ, có), mỗi dòng nằm ở shard của `account_id` của nó.
- Hai lần ghi ở hai shard: **saga/outbox + idempotency key + đối soát**.

## 4. Truy vấn theo chiều phụ làm sao?

| Cách | Hợp với |
|---|---|
| Scatter-gather mọi shard | Job nội bộ, không cho API p99 thấp (tail latency = shard chậm nhất) |
| Bản sao theo `shop_id` (bảng phụ hoặc Elasticsearch), cập nhật qua outbox/CDC → Kafka | API; chấp nhận trễ vài giây, có job đối soát |

Shop rất lớn cần thêm bucket `(shop_id, tháng)`. Nguồn sự thật vẫn là bảng shard theo `user_id`.

## Tóm tắt

- Shard key = thực thể gốc của truy vấn nóng, đều, bất biến.
- Tránh key ít giá trị hoặc đơn điệu.
- Partition quá to: thêm bucket thời gian.
- Chiều truy vấn khác: bản sao bất đồng bộ, không scatter-gather.
- Thanh toán: bút toán kép theo tài khoản, saga + đối soát.

## Câu hỏi nối tiếp

- **ID toàn cục sinh thế nào?** Snowflake/UUIDv7 thay cho auto-increment từng shard.
- **Kiểm key trước khi chốt thế nào?** Viết danh sách truy vấn và đánh dấu truy vấn nào đi một shard.
- **Bẫy:** Chọn key theo cột có sẵn trong mọi bảng (`created_at`) mà không xét điểm nóng.
