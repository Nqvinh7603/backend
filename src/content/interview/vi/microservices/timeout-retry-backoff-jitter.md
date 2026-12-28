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

Không có timeout thì một dependency treo có thể giữ hết thread của mình. Chỉ retry lỗi thoáng qua, ở một tầng, chờ lâu dần (backoff) và cộng độ trễ ngẫu nhiên (jitter).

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

## 1. Thiếu timeout làm cạn thread pool

Tomcat mặc định có 200 thread. Gọi SMS không timeout thì mỗi request giữ một thread, đủ 200 cái là API nào cũng xếp hàng, kể cả API không dính tới SMS.

Đặt connect timeout ngắn, 1–2 giây. Read timeout dựa vào p99 của bên kia, mức mà 99% lời gọi đã xong; mặc định thường rất dài hoặc vô hạn. Thêm một deadline tổng cho mọi lần thử: read timeout 3 giây, gọi 3 lần là người dùng chờ 9 giây.

## 2. Lỗi nào nên retry, lỗi nào không

| Retry | Không retry |
|---|---|
| timeout, lỗi kết nối | 400, 401, 403, 404, 422 |
| 429 (theo `Retry-After`) | lỗi validate, lỗi nghiệp vụ |
| 502, 503, 504 | thao tác ghi không idempotent |

Request sai thì gửi lại y nguyên vẫn sai.

## 3. Backoff và jitter tránh retry dồn cùng lúc

Một nghìn client cùng chờ đúng 100 ms thì dependency vừa hồi phục lại quá tải. Jitter rải chúng ra:

```java
long exp = Math.min(10_000, 100 * (1L << attempt));          // 100, 200, 400… tối đa 10 s
long sleep = ThreadLocalRandom.current().nextLong(exp + 1);  // full jitter: 0..exp
```

## 4. Chỉ retry ở một tầng, có retry budget

Mỗi tầng gọi tối đa 3 lần thì tầng cuối nhận 3 × 3 × 3 = 27 lời gọi cho một request, đúng lúc nó đang yếu. Chọn một tầng để retry và đặt retry budget, ví dụ không quá 10% lưu lượng.

## Câu hỏi nối tiếp

- **Retry connect hay read timeout an toàn hơn?** Connect, vì request chưa tới nơi. Read timeout thì bên kia có thể đã xử lý xong.
- **`@TimeLimiter` bọc code đồng bộ được không?** Không, chỉ cho `CompletionStage` và reactive; code đồng bộ đặt timeout ở HTTP client.
- **Bẫy:** Tăng số lần retry khi dependency quá tải chỉ dồn thêm tải, từ chậm thành sập.
