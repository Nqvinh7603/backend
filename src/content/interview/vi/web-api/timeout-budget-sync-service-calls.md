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

Đặt **deadline tổng ở cửa ngoài** rồi **truyền xuống**, **tầng trong ngắn hơn tầng ngoài**. Dependency chậm nguy hiểm vì **giữ thread và connection**.

```mermaid
flowchart TD
  G["gateway 2s"] -->|"1,8s"| A["service A"]
  A -->|"1,2s"| B["service B"]
  B -->|"800ms"| C["service C"]
  C -.->|"đối tác chậm"| X["thread bị giữ, pool cạn"]
  X --> P["bulkhead, circuit breaker,<br/>fallback"]
```




**3 ý phải nói:**

1. Chia thời gian từ ngoài vào.
2. Bulkhead, circuit breaker, fallback.
3. Chỉ retry ở một tầng.

## 1. Vì sao một API chậm làm sập cả service?

Giống một quầy thu ngân bị kẹt máy: khách xếp hàng dồn sang các quầy khác, cả siêu thị tắc.

Tomcat có **200 thread**. API đối tác từ 100 ms tăng lên 30 giây, 50 request/giây gọi nó: sau **4 giây** cả 200 thread đều đứng chờ. Mọi endpoint khác xếp hàng theo, health check fail, lỗi lan ngược.

## 2. Chia timeout thế nào?

- **Từ ngoài vào**: gateway 2 giây → A 1,8 giây → B 1,2 giây → C 800 ms.
- **Connect timeout** ngắn (~500 ms), **read timeout** theo p99 của dependency.
- **Retry ở một tầng**: 4 tầng, mỗi tầng retry 3 lần là **3⁴ = 81 lần** gọi xuống đáy.

## 3. Cách ly lỗi thế nào?

```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner")        // giới hạn số lời gọi đồng thời
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```

- **Bulkhead**: chỉ tính năng đó lỗi, phần khác vẫn chạy.
- **Circuit breaker**: lỗi nhiều thì ngắt, trả lỗi ngay.
- **Fallback**: trả dữ liệu cache.

## Câu hỏi nối tiếp

- **Virtual thread có giải quyết?** Không hẳn; pool connection và dependency vẫn cạn, vẫn cần timeout.
- **Bước không cần kết quả ngay?** Chuyển sang gọi bất đồng bộ qua event.
- **Bẫy:** "Đặt timeout dài cho chắc." Timeout dài biến một dependency chậm thành sự cố toàn hệ thống.
