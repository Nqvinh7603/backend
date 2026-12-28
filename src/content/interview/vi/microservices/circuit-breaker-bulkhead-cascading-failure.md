---
title: "Circuit breaker và bulkhead hoạt động thế nào để chặn sự cố dây chuyền?"
level: mid
access: pro
order: 330
subtopic: resilience
tags: [resilience, circuit-breaker, bulkhead, resilience4j]
posts: [timeout-retry-va-circuit-breaker]
related: [timeout-retry-backoff-jitter, api-gateway-spring-cloud-gateway, sync-vs-async-service-communication]
quiz:
  question: "Nhà cung cấp SMS chậm 30 giây mỗi lời gọi và giữ hết thread, làm cả API thanh toán không liên quan cũng treo. Cơ chế nào giới hạn phần tài nguyên nó được dùng?"
  options:
    - "Retry ba lần ở mọi tầng để lời gọi chậm sớm thành công"
    - "Bulkhead riêng cho SMS: giới hạn số lời gọi đồng thời tới nó"
    - "Tăng thread pool lên 2.000 để lúc nào cũng còn thread trống"
    - "Liveness probe gọi tới SMS để Kubernetes restart pod"
  answer: 1
  why: "Bulkhead chia ngăn tài nguyên theo dependency, nên SMS chậm chỉ chiếm phần của nó. Tăng pool chỉ trì hoãn vì thread vẫn bị giữ hết, còn liveness phụ thuộc dependency ngoài chỉ làm pod restart vô ích."
  wrong:
    - "Retry ở nhiều tầng nhân số lời gọi lên, mỗi lời gọi lại giữ thread thêm 30 giây, nên càng nghẽn."
    - "2.000 thread rồi cũng bị lời gọi 30 giây giữ hết, chỉ muộn hơn một chút, lại tốn thêm bộ nhớ."
    - "Restart pod không làm nhà cung cấp SMS nhanh lên. Pod chỉ restart liên tục và làm API thanh toán gián đoạn theo."
---

## Trả lời ngắn

Circuit breaker đếm lời gọi lỗi và chậm, vượt ngưỡng thì từ chối ngay. Bulkhead giới hạn số lời gọi đồng thời tới từng dependency, để một bên chậm không chiếm hết thread.

```mermaid
flowchart TD
  C["CLOSED: đếm lỗi, chậm"] -->|"vượt ngưỡng"| O["OPEN: từ chối ngay"]
  O -->|"hết waitDuration"| H["HALF_OPEN: vài lời gọi thử"]
  H -->|"thử thành công"| C
  H -->|"thử vẫn lỗi"| O
```

**3 ý phải nói:**

1. Breaker đếm cả lỗi lẫn lời gọi chậm.
2. Bulkhead riêng cho từng dependency.
3. Thêm timeout, retry một tầng, fallback.

## 1. Một dependency chậm gây sự cố dây chuyền

Nhà cung cấp SMS không báo lỗi, chỉ trả lời sau 30 giây. Tomcat mặc định có 200 thread, nên 7 lời gọi SMS mỗi giây là đủ giữ hết (7 × 30 = 210). API thanh toán không dính gì tới SMS cũng hết thread để chạy.

```text
SMS chậm 30 giây → thread bị giữ hết → API thanh toán cũng treo
→ health check chậm → pod bị restart → tải dồn sang pod còn lại
```

Tăng thread pool chỉ làm chuyện này tới muộn hơn.

## 2. Cấu hình circuit breaker và bulkhead bằng Resilience4j

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2)).slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30)).build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

SMS giữ nhiều nhất 20 thread, 180 thread còn lại vẫn phục vụ thanh toán.

Breaker mở khi từ 50% lời gọi bị lỗi, hoặc từ 50% kéo dài quá 2 giây. Bỏ phần đếm lời gọi chậm thì nó cứ đóng suốt sự cố trên, vì SMS có trả lỗi nào đâu. Mở được 30 giây, nó cho vài lời gọi đi thử.

## 3. Fallback khi lời gọi bị từ chối

Danh mục sản phẩm có thể lấy từ cache cũ, tin SMS có thể xếp hàng gửi sau. Riêng thanh toán thì báo "đang xử lý", đừng giả là thành công.

Mỗi lời gọi vẫn cần timeout, đặt dựa theo p99. Retry chỉ nên nằm ở một tầng và có jitter.

## Câu hỏi nối tiếp

- **Retry và CircuitBreaker, cái nào bọc ngoài?** Retry bọc ngoài, để breaker đếm từng lần thử.
- **Dùng virtual thread thì bỏ bulkhead được chưa?** Chưa. Connection pool và quota của bên thứ ba vẫn có hạn.
- **Spring Framework 7 có breaker sẵn không?** Không. Nó có `@Retryable` và `@ConcurrencyLimit`; breaker vẫn dùng Resilience4j.
- **Bẫy:** Cho liveness probe gọi cả DB lẫn SMS thì SMS chậm là hàng loạt pod khoẻ bị restart.
