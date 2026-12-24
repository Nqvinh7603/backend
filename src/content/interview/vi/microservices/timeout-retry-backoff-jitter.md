---
title: "Vì sao mọi lời gọi ra ngoài cần timeout, và retry với backoff, jitter thế nào cho đúng?"
level: junior
access: pro
order: 310
subtopic: resilience
tags: [resilience, timeout, retry]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, idempotency-key-external-call-timeout, idempotency-distributed-systems, timeout-budget-sync-service-calls]
quiz:
  question: "Ba tầng gọi nối tiếp, tầng nào cũng gọi tối đa 3 lần (tính cả lần đầu). Tầng cuối lỗi thì nó có thể nhận bao nhiêu lời gọi cho một request, và sửa thế nào?"
  options:
    - "3 lời gọi; retry ở nhiều tầng không sao cả"
    - "27 lời gọi; chỉ retry ở một tầng và đặt retry budget"
    - "9 lời gọi; thêm retry ở tầng thứ tư cho chắc"
    - "1 lời gọi; tầng trên tự huỷ retry khi tầng dưới đã retry"
  answer: 1
  why: "Retry ở nhiều tầng nhân lên: 3 × 3 × 3 = 27 lời gọi dồn vào đúng dependency đang yếu. Retry ở một tầng, có retry budget, backoff và jitter, mới không làm sự cố nặng thêm."
  wrong:
    - "Mỗi tầng trên lặp lại cả chuỗi retry của tầng dưới, nên số lời gọi nhân lên chứ không dừng ở 3."
    - "9 là mới tính hai tầng; ba tầng là 3 × 3 × 3. Thêm tầng retry thứ tư sẽ đẩy lên 81."
    - "Các tầng không biết gì về retry của nhau. Tầng trên chỉ thấy lỗi và gọi lại, trừ khi tự thiết kế retry budget."
---

## Trả lời ngắn

**Không có timeout** thì dependency treo giữ thread mãi, cả API không liên quan cũng chết. Chỉ retry **lỗi thoáng qua**, ở **một tầng**, bằng **backoff tăng dần có jitter** (độ trễ ngẫu nhiên).

```mermaid
flowchart TD
  C["Gọi dependency, có timeout"] --> E["Lỗi gì?"]
  E -->|"400, 401, 404, 422"| N["Không retry"]
  E -->|"timeout, 429, 503"| I["Thao tác idempotent?"]
  I -->|"không"| N
  I -->|"có"| R["Backoff + full jitter"]
```

**3 ý phải nói:**

1. Luôn có timeout và deadline tổng.
2. Không retry lỗi do request.
3. Retry một tầng, có giới hạn.

## 1. Đặt timeout thế nào?

Giống gọi điện cho người không nghe máy: đổ chuông mãi thì mình chẳng làm được gì khác. Gọi lại thì nên chờ lâu dần, không bấm gọi liên tục.

- **Connect timeout** ngắn (1–2 giây).
- **Read timeout** theo p99 của bên kia, không để mặc định.
- **Deadline tổng** cho mọi lần retry, để người dùng không chờ 3 lần timeout.

## 2. Lỗi nào retry, lỗi nào không?

| Retry | Không retry |
|---|---|
| timeout, lỗi kết nối | 400, 401, 403, 404, 422 |
| 429 (theo `Retry-After`) | lỗi validate, lỗi nghiệp vụ |
| 502, 503, 504 | thao tác ghi không idempotent |

Lỗi do request thì gửi lại y nguyên vẫn sai.

## 3. Backoff, jitter và số tầng retry?

```java
long exp = Math.min(10_000, 100 * (1L << attempt));          // 100, 200, 400… tối đa 10 s
long sleep = ThreadLocalRandom.current().nextLong(exp + 1);  // full jitter: 0..exp
```

- Không có jitter, nghìn client lỗi cùng lúc sẽ retry cùng lúc (thundering herd).
- Retry nhiều tầng **nhân tải**: 3 tầng × 3 lần gọi = **27 lời gọi** dồn vào dependency đang yếu.
- Chỉ retry ở một tầng, kèm **retry budget** (ví dụ tối đa 10% lưu lượng là retry).

## Câu hỏi nối tiếp

- **Connect hay read timeout an toàn để retry hơn?** Connect: với read timeout, bên kia có thể đã xử lý xong.
- **`@TimeLimiter` dùng cho code đồng bộ được không?** Không, chỉ bọc kiểu async (`CompletionStage`, reactive); code đồng bộ đặt timeout ở HTTP client.
- **Bẫy:** "Retry nhiều lần làm hệ thống bền hơn." Khi dependency quá tải, retry không giới hạn chính là thứ làm nó sập hẳn.
