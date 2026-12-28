---
title: "Request đi qua chuỗi 4 service gọi đồng bộ, bạn thiết kế timeout thế nào để một dependency chậm không kéo sập cả hệ thống?"
level: senior
access: max
order: 430
subtopic: failure-handling
tags: [timeout, resilience, microservices]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [what-happens-when-calling-https-url, server-overload-502-503-504, idempotency-key-rest-api, timeout-retry-backoff-jitter]
quiz:
  question: "Client gọi A → B → C → D đồng bộ; client và mỗi service gọi xuống đều thử tối đa 3 lần khi lỗi. D chậm thì bị gọi tối đa bao nhiêu lần cho một request?"
  options:
    - "12 lần"
    - "81 lần"
    - "4 lần"
    - "3 lần"
  answer: 1
  why: "Retry nhân lên qua từng tầng: 3 × 3 × 3 × 3 = 81, không phải cộng lại thành 12. Vì vậy chỉ retry ở đúng một tầng, có backoff và jitter."
  wrong:
    - "Số lần thử không cộng lại. Mỗi lần thử ở tầng trên kéo theo đủ 3 lần thử ở tầng dưới, nên phải nhân."
    - "4 chỉ là số tầng trong chuỗi, chưa tính một lần retry nào."
    - "3 chỉ đúng khi duy nhất tầng sát đáy retry. Ở đây tầng nào cũng thử 3 lần."
---

## Trả lời ngắn

Đặt deadline tổng ở gateway rồi truyền phần thời gian còn lại xuống, tầng trong ngắn hơn tầng ngoài. Thiếu nó, một dependency chậm sẽ giữ hết thread và connection của service gọi tới.

```mermaid
flowchart TD
  G["gateway 2s"] -->|"1,8s"| A["service A"]
  A -->|"1,2s"| B["service B"]
  B -->|"800ms"| C["service C"]
  C -.->|"đối tác chậm"| X["thread bị giữ, pool cạn"]
  X --> P["bulkhead, circuit breaker,<br/>fallback"]
```

**3 ý phải nói:**

1. Chia thời gian từ ngoài vào trong.
2. Bulkhead, circuit breaker, fallback.
3. Chỉ retry ở một tầng.

## 1. API đối tác chậm giữ hết 200 thread Tomcat sau 4 giây

Khi API đối tác trả lời trong 100 ms, 50 request mỗi giây chỉ chiếm khoảng 5 thread. Khi nó chậm lên 30 giây, mỗi giây có thêm 50 thread đứng chờ, nên sau 4 giây cả 200 thread của Tomcat đều bận.

Endpoint khác cũng phải xếp hàng, health check fail, và service gọi tới bạn cạn thread theo.

## 2. Timeout tầng trong ngắn hơn tầng ngoài

Gateway có 2 giây cho cả request. Nó chờ A tối đa 1,8 giây, A chờ B 1,2 giây, B chờ C 800 ms. Khi C chậm, B vẫn kịp trả lỗi trước khi A bỏ cuộc. gRPC có sẵn deadline, REST thì tự gửi thời gian còn lại qua header.

Connect timeout để khoảng 500 ms, read timeout dựa vào p99 của dependency. Chỉ retry ở một tầng: cả bốn tầng đều thử 3 lần thì tầng đáy có thể nhận 3⁴ = 81 lời gọi.

## 3. Bulkhead và circuit breaker cách ly lời gọi tới đối tác

```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner")        // giới hạn số lời gọi đồng thời
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```

Bulkhead giới hạn số lời gọi đồng thời, nên đối tác chậm không chiếm hết tài nguyên. Khi tỉ lệ lỗi vượt ngưỡng, circuit breaker tạm ngừng gọi. Cả hai trường hợp đều chuyển sang `cachedRates` để trả dữ liệu cache.

## Câu hỏi nối tiếp

- **Virtual thread có giải quyết không?** Không hẳn. Connection pool vẫn cạn, nên vẫn cần timeout.
- **Bước không cần kết quả ngay thì sao?** Gửi event để xử lý bất đồng bộ.
- **Bẫy:** Đặt timeout 60 giây cho chắc thì mỗi thread bị giữ tới 60 giây, một dependency chậm đủ làm nghẽn cả hệ thống.
