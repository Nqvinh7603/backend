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

Shard key tốt **khớp truy vấn chính**, **phân bố đều**, **không đổi**: ví dụ `user_id` cho đơn hàng. Truy vấn theo **chiều khác** dùng **bản sao đánh khoá theo chiều đó**.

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

## 1. Tiêu chí chọn shard key?

Giống chia thư theo tên người nhận: mỗi người lấy thư ở đúng một ngăn; chia theo ngày gửi thì thư hôm nay dồn một ngăn.
- **Nhiều giá trị, đều**: tránh `country` (vài giá trị, một nước chiếm 90%).
- **Khớp truy vấn nóng**: mỗi request chính chạm **đúng một shard**.
- **Không đổi**: đổi key là phải di chuyển dữ liệu.
- **Không tăng dần**: `created_at` dồn mọi ghi vào shard mới nhất.

## 2. Truy vấn theo chiều khác làm sao?

Đơn shard theo `user_id`, nhưng người bán cần xem đơn theo `seller_id`.

| Cách | Hợp với |
|---|---|
| Hỏi mọi shard rồi gộp (scatter-gather) | job nội bộ; API thì chậm bằng shard chậm nhất |
| Bản sao đánh khoá theo `seller_id`, cập nhật qua outbox/CDC | API; chấp nhận trễ vài giây, có job đối soát |

Nguồn sự thật vẫn là bảng shard theo `user_id`.

## 3. Ví dụ tin nhắn chat?

Shard theo `channel_id`, trong kênh sắp theo thời gian. Kênh khổng lồ thì thêm **bucket thời gian**: `(channel_id, bucket)`.

## Câu hỏi nối tiếp

- **ID toàn cục sinh thế nào?** Snowflake hoặc UUIDv7 thay cho auto-increment từng shard.
- **Thanh toán chạm hai tài khoản ở hai shard?** Hoãn shard lâu nhất có thể; buộc phải thì saga + khoá idempotency + đối soát.
- **Bẫy:** Chọn key theo cột có sẵn trong mọi bảng (`created_at`) mà không xét điểm nóng.
