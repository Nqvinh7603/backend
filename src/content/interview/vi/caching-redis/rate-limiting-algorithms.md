---
title: "Các thuật toán rate limiting: fixed window, sliding window, token bucket, leaky bucket khác nhau thế nào?"
level: mid
access: free
order: 130
tags: [rate-limiting, algorithms]
posts: [rate-limiting-thuat-toan-va-redis]
related: [redis-distributed-rate-limiter]
---

## Trả lời ngắn

Fixed window đếm request trong từng khung cố định, đơn giản nhưng cho phép gấp đôi giới hạn ở ranh giới hai khung. Sliding window log/counter làm mượt ranh giới. Token bucket nạp token đều đặn và cho phép burst tới dung lượng bucket. Leaky bucket xả request ra với tốc độ cố định, dàn đều lưu lượng nhưng không cho burst.

## Giải thích sâu

### Vấn đề của fixed window

Giới hạn 100 req/phút: client gửi 100 request lúc 00:59 và 100 request lúc 01:00, tức 200 request trong 2 giây mà vẫn hợp lệ. Ngoài ra mọi client bị reset cùng lúc đầu phút, dễ tạo "đợt sóng".

### So sánh

| Thuật toán | Bộ nhớ / key | Burst | Độ chính xác |
|---|---|---|---|
| Fixed window | 1 counter | Gấp 2 ở biên | Thấp |
| Sliding log (ZSET timestamp) | O(số request) | Không | Chính xác |
| Sliding window counter | 2 counter | Ít | Xấp xỉ tốt |
| Token bucket | tokens + lastRefill | Có, tới capacity | Tốt |
| Leaky bucket | queue / mức nước | Không, tốc độ ra cố định | Tốt |

Sliding window counter ước lượng: `count = current + previous × (1 − elapsed/window)`. Cloudflare báo cáo sai số rất nhỏ với cách này, chỉ tốn hai counter.

Token bucket: mỗi request trừ 1 token; token được nạp `rate` mỗi giây đến tối đa `capacity`. Không cần timer, chỉ cần tính lại lúc có request: `tokens = min(cap, tokens + (now − last) × rate)`. Đây là mô hình của Guava `RateLimiter`, Bucket4j, AWS API Gateway.

Leaky bucket hợp khi phía sau cần lưu lượng đều (gọi API đối tác có giới hạn cứng), token bucket hợp cho API công khai muốn cho người dùng burst ngắn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu rõ trả về gì khi bị chặn: HTTP 429 kèm `Retry-After` và header `RateLimit-*`.
- Hỏi tiếp: limit theo khoá nào? user id, API key, IP; nhiều tầng (global, per tenant, per endpoint).
- Ý Senior: chọn thuật toán theo hành vi muốn có với burst, rồi mới chọn cài đặt.
- **Hiểu lầm thường gặp:** token bucket và leaky bucket giống nhau. Token bucket cho burst, leaky bucket ép tốc độ ra không đổi.
