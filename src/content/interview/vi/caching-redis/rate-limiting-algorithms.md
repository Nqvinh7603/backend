---
title: "Các thuật toán rate limiting: fixed window, sliding window, token bucket, leaky bucket khác nhau thế nào?"
level: mid
access: free
order: 420
subtopic: redis-patterns
tags: [rate-limiting, algorithms]
posts: [rate-limiting-thuat-toan-va-redis]
related: [redis-distributed-rate-limiter]
quiz:
  question: "Fixed window giới hạn 100 request/phút. Client gửi 100 request lúc 00:59 và 100 request lúc 01:00. Chuyện gì xảy ra?"
  options:
    - "100 request sau bị chặn vì vượt 100 trong một phút"
    - "Mỗi đợt chỉ 50 request được qua vì giới hạn chia đều"
    - "Cả 200 đều qua, vì hai đợt rơi vào hai cửa sổ khác nhau"
    - "Đợt sau bị xếp hàng và xả dần đều theo thời gian"
  answer: 2
  why: "Fixed window đếm theo cửa sổ cố định, nên 200 request trong 2 giây vẫn hợp lệ ở biên. Sliding window làm mượt biên; xả đều là hành vi của leaky bucket."
---

## Trả lời ngắn

Bốn thuật toán khác nhau ở cách xử lý **burst**: **fixed window** đơn giản nhưng cho **gấp đôi giới hạn ở ranh giới**, **sliding window** làm mượt ranh giới, **token bucket** cho burst tới dung lượng bucket, **leaky bucket** xả ra với **tốc độ cố định**.

```mermaid
flowchart TD
  Q{"Muốn gì với burst?"} -->|"cho burst ngắn"| TB["Token bucket"]
  Q -->|"lưu lượng ra đều"| LB["Leaky bucket"]
  Q -->|"chính xác mà rẻ"| SW["Sliding window counter"]
  Q -->|"đơn giản nhất"| FW["Fixed window,<br/>gấp đôi ở biên"]
```

**3 ý phải nói:**

1. **Fixed window** sai ở biên: 100 req lúc 00:59 và 100 lúc 01:00 là **200 request trong 2 giây** vẫn hợp lệ.
2. **Sliding window counter** chỉ cần **hai counter**, xấp xỉ tốt; **sliding log** chính xác nhưng tốn bộ nhớ theo số request.
3. **Token bucket** cho burst, không cần timer (Guava, Bucket4j); **leaky bucket** khi phía sau cần **lưu lượng đều**.

## 1. Fixed window sai ở đâu?

Giới hạn 100 req/phút: gửi 100 request lúc 00:59 và 100 request lúc 01:00, tức **200 request trong 2 giây** mà vẫn hợp lệ. Mọi client còn bị reset cùng lúc đầu phút, dễ tạo "đợt sóng".

## 2. So sánh các thuật toán?

| Thuật toán | Bộ nhớ mỗi key | Burst | Độ chính xác |
|---|---|---|---|
| Fixed window | 1 counter | Gấp 2 ở biên | Thấp |
| Sliding log (ZSET timestamp) | Theo số request | Không | Chính xác |
| Sliding window counter | 2 counter | Ít | Xấp xỉ tốt |
| Token bucket | tokens + lastRefill | Có, tới capacity | Tốt |
| Leaky bucket | Hàng đợi / mức nước | Không | Tốt |

## 3. Sliding window counter và token bucket tính thế nào?

```text
Sliding window counter: count = current + previous × (1 − elapsed / window)
Token bucket:           tokens = min(cap, tokens + (now − last) × rate)
                        cho qua nếu tokens ≥ 1, rồi trừ 1
```

- Sliding counter chỉ tốn hai counter; Cloudflare báo sai số rất nhỏ với cách này.
- Token bucket **không cần timer**, chỉ tính lại lúc có request. Đây là mô hình của Guava `RateLimiter`, Bucket4j, AWS API Gateway.

## 4. Token bucket hay leaky bucket?

- **Leaky bucket**: khi phía sau cần **lưu lượng đều**, ví dụ gọi API đối tác có giới hạn cứng.
- **Token bucket**: API công khai muốn **cho người dùng burst ngắn**.

## Câu hỏi nối tiếp

- **Bị chặn thì trả gì?** HTTP 429 kèm `Retry-After` và header `RateLimit-*`.
- **Limit theo khoá nào?** User id, API key, IP; nhiều tầng (global, theo tenant, theo endpoint).
- **Rate limit để làm gì?** Chặn brute-force và bot, chống **noisy neighbor** (một khách ăn hết tài nguyên của người khác), giữ chi phí API trả tiền (SMS, LLM), và chia gói dịch vụ (Free 60 req/phút, Pro 1.000).
- **Bẫy:** "Token bucket và leaky bucket giống nhau." Token bucket cho burst, leaky bucket ép tốc độ ra không đổi.

::::deep[Chọn thuật toán theo bài toán cụ thể]
| Bài toán | Thuật toán | Vì sao |
|---|---|---|
| Ô gợi ý tìm kiếm, gõ nhanh 5–10 req/giây | Token bucket | Cho burst ngắn, chặn khi kéo dài |
| Đẩy lệnh sang cổng thanh toán giới hạn 50 TPS | Leaky bucket (hàng đợi) | Tốc độ ra đều, phía sau không bị dội |
| OTP: tối đa 3 tin trong 5 phút mỗi số | Fixed window hoặc sliding log | Số nhỏ, cần dễ giải thích cho người dùng |
| Đăng nhập sai tối đa 5 lần trong bất kỳ 15 phút nào | Sliding log (ZSET) | Cần chính xác, số sự kiện mỗi key ít |
| Quota 10.000 req/giờ cho hàng triệu API key | Sliding window counter | Hai counter mỗi key, bộ nhớ nhỏ |
::::
