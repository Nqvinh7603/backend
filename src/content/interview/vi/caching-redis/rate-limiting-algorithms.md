---
title: "Các thuật toán rate limiting: fixed window, sliding window, token bucket, leaky bucket khác nhau thế nào?"
level: mid
access: pro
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
  wrong:
    - "Fixed window không nhìn 60 giây gần nhất. Nó đếm theo từng phút riêng, và 01:00 bắt đầu bộ đếm mới từ 0."
    - "Bộ đếm chỉ cộng dồn tới 100 trong cửa sổ, không chia giới hạn theo đợt hay theo giây."
    - "Xếp hàng rồi xả đều là leaky bucket. Fixed window chỉ cho qua hoặc chặn, không giữ request lại."
---

## Trả lời ngắn

Khác nhau ở cách xử lý **dồn dập**: **fixed window** **lọt gấp đôi ở biên**, **sliding window** làm mượt biên, **token bucket** cho dồn ngắn, **leaky bucket** xả đều.

```mermaid
flowchart TD
  Q{"Muốn gì với burst?"} -->|"cho dồn ngắn"| TB["Token bucket"]
  Q -->|"đầu ra đều"| LB["Leaky bucket"]
  Q -->|"chính xác mà rẻ"| SW["Sliding window counter"]
  Q -->|"đơn giản nhất"| FW["Fixed window"]
```

**3 ý phải nói:**

1. Fixed window lọt gấp đôi ở biên.
2. Sliding window chỉ cần hai counter.
3. Token bucket cho dồn, leaky bucket ép đều.

## 1. Fixed window sai ở đâu?

Giống vé tháng tính theo lịch: dùng hết cuối tháng này, sang đầu tháng sau lại dùng hết tiếp.

Giới hạn 100 request/phút: gửi 100 lúc 00:59 và 100 lúc 01:00 là **200 request trong 2 giây** vẫn hợp lệ.

## 2. So sánh các thuật toán?

| Thuật toán | Bộ nhớ mỗi key | Burst |
|---|---|---|
| Fixed window | 1 counter | gấp 2 ở biên |
| Sliding log | theo số request | không |
| Sliding window counter | 2 counter | ít |
| Token bucket | số token + lần nạp cuối | có, tới dung lượng |
| Leaky bucket | hàng đợi | không |

## 3. Token bucket tính thế nào?

```text
tokens = min(cap, tokens + (now − last) × rate)
cho qua nếu tokens ≥ 1, rồi trừ 1
```

Không cần timer, chỉ tính lại khi có request. Guava `RateLimiter`, Bucket4j dùng mô hình này.

## Câu hỏi nối tiếp

- **Bị chặn thì trả gì?** HTTP 429 kèm `Retry-After`.
- **Limit theo khoá nào?** User id, API key, IP; có thể nhiều tầng (toàn hệ thống, theo khách, theo endpoint).
- **Bẫy:** "Token bucket và leaky bucket giống nhau." Token bucket cho dồn, leaky bucket ép tốc độ ra không đổi.
