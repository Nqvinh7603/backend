---
title: "Chọn shard key thế nào, và xử lý truy vấn không đi theo shard key ra sao?"
level: senior
access: pro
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
---

## Trả lời ngắn

Shard key tốt là **thực thể gốc của truy vấn chính**, nhiều giá trị, **phân bố đều**, **không đổi**: ví dụ `user_id` cho đơn hàng. Truy vấn theo **chiều khác** dùng **bản sao đánh khoá theo chiều đó**, cập nhật bất đồng bộ.

```mermaid
flowchart TD
  O["orders<br/>shard theo user_id"] -->|"outbox / CDC"| S["orders_by_shop<br/>shard theo shop_id"]
  U["Đơn của user"] --> O
  SH["Đơn của shop"] --> S
```

**3 ý phải nói:**

1. Shard key = **thực thể gốc của truy vấn nóng**, phân bố đều, bất biến; tránh key **ít giá trị hoặc đơn điệu**; partition quá to thì thêm **bucket thời gian**.
2. Chiều truy vấn khác: **bản sao bất đồng bộ** qua outbox/CDC, không scatter-gather trên API.
3. Thanh toán: **bút toán kép theo tài khoản**, saga + **đối soát**.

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

## Câu hỏi nối tiếp

- **ID toàn cục sinh thế nào?** Snowflake/UUIDv7 thay cho auto-increment từng shard.
- **Kiểm key trước khi chốt thế nào?** Viết danh sách truy vấn và đánh dấu truy vấn nào đi một shard.
- **Bẫy:** Chọn key theo cột có sẵn trong mọi bảng (`created_at`) mà không xét điểm nóng.
