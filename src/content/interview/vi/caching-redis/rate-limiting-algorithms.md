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

Bốn cách khác nhau khi request dồn dập. Fixed window lọt gấp đôi ở biên, sliding window làm mượt biên. Token bucket cho dồn một đợt ngắn, leaky bucket xả đều.

```mermaid
flowchart TD
  Q{"Muốn gì với burst?"} -->|"cho dồn ngắn"| TB["Token bucket"]
  Q -->|"đầu ra đều"| LB["Leaky bucket"]
  Q -->|"chính xác mà rẻ"| SW["Sliding window counter"]
  Q -->|"đơn giản nhất"| FW["Fixed window"]
```

**3 ý phải nói:**

1. Fixed window lọt gấp đôi ở biên.
2. Sliding window counter chỉ cần hai counter.
3. Token bucket cho dồn, leaky bucket ép đều.

## 1. Fixed window cho lọt gấp đôi ở biên

Giới hạn là 100 request mỗi phút. Client gửi 100 cái lúc 00:59 rồi 100 cái nữa lúc 01:00 (phút:giây). Fixed window giữ một counter cho mỗi phút, sang phút mới về 0, nên cả 200 đều qua.

## 2. Sliding log và sliding window counter

Cách chính xác là sliding log: lưu thời điểm từng request rồi đếm trong 60 giây gần nhất. Giới hạn càng cao thì mỗi key càng tốn RAM.

Sliding window counter chỉ giữ số đếm của phút trước và phút này, rồi ước lượng. Tới 01:15, cửa sổ 60 giây còn phủ 75% phút trước, nên lấy 75% số của phút trước cộng số của phút này. Phút trước dùng hết 100 thì chỉ còn chỗ cho 25 request. Phần lớn API dùng cách này.

## 3. Token bucket và leaky bucket

Ví dụ token bucket: xô 10 token, mỗi giây nạp 2.

```text
tokens = min(cap, tokens + (now − last) × rate)
cho qua nếu tokens ≥ 1, rồi trừ 1
```

Xô đầy thì client gửi liền 10 request được ngay. Dùng cạn rồi nghỉ 3 giây thì có lại 6 token. Không cần timer, chỉ tính khi có request tới. Guava `RateLimiter` và Bucket4j dùng mô hình này.

Leaky bucket xếp request vào hàng đợi rồi cho ra đều. Chọn nó khi hệ thống phía sau chỉ chịu được nhịp đều.

## Câu hỏi nối tiếp

- **Bị chặn thì trả gì?** HTTP 429 kèm `Retry-After`.
- **Limit theo khoá nào?** User id, API key, IP; có thể nhiều tầng (toàn hệ thống, theo khách, theo endpoint).
- **Bẫy:** Lẫn token bucket với leaky bucket. Đặt token bucket trước đối tác chỉ chịu tốc độ đều thì đợt dồn vẫn làm họ quá tải.
