---
title: "API gọi song song ba service, một cái thỉnh thoảng treo. Bạn thiết kế thế nào?"
level: senior
access: pro
order: 430
subtopic: async-virtual-threads
tags: [completablefuture, timeout, resilience]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, thread-pool-sizing, java-virtual-threads, timeout-budget-sync-service-calls, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "Bạn gọi `cf.orTimeout(2, SECONDS)` cho một HTTP call hay treo, nhưng HTTP client không đặt read timeout. Sau 2 giây chuyện gì xảy ra?"
  options:
    - "HTTP call bị huỷ và thread được trả về pool ngay lập tức"
    - "JVM interrupt thread đang chạy nên socket được đóng lại"
    - "Future hoàn thành với `TimeoutException`, nhưng thread vẫn bị chiếm"
    - "Không có gì: `orTimeout` chỉ có tác dụng khi ai đó gọi `get()`"
  answer: 2
  why: "`orTimeout` chỉ hoàn thành future bằng lỗi, không dừng công việc bên dưới, nên thread vẫn bị giữ tới khi call kết thúc. Muốn giải phóng thread thì đặt connect/read timeout ở chính HTTP client."
---

## Trả lời ngắn

Chạy ba lời gọi trên **executor riêng có giới hạn**, đặt **timeout ở HTTP client** cho từng nhánh, cho **nhánh phụ degrade** về giá trị mặc định, và bọc cả request trong một **ngân sách thời gian tổng**. Nhánh hay treo thêm **bulkhead + circuit breaker**.

```mermaid
flowchart TD
  R["Request<br/>ngân sách tổng 1 s"] --> P["Executor riêng có giới hạn"]
  P --> U["user, price: bắt buộc"]
  P --> C["recs: degrade được"]
  U -->|"lỗi hoặc quá hạn"| F["Fail cả request"]
  C -->|"quá 300 ms"| D["Trả list rỗng"]
  U --> M["Gộp thành Page"]
  C --> M
```

**3 ý phải nói:**

1. **Timeout ở HTTP client** (connect/read): `orTimeout` chỉ hoàn thành future với lỗi, **thread vẫn bị chiếm** tới khi call kết thúc.
2. Tách **nhánh bắt buộc** với **nhánh degrade được** (`completeOnTimeout`, `exceptionally` trả mặc định), tất cả nằm trong **ngân sách tổng**.
3. Dependency hay treo cần **bulkhead** (pool hoặc `Semaphore` riêng) và **circuit breaker** để fail fast, không kéo cả service xuống.

## 1. Code trông thế nào?

```java
var user  = supplyAsync(() -> userClient.get(id), pool);    // bắt buộc
var price = supplyAsync(() -> priceClient.get(id), pool);   // bắt buộc
var recs  = supplyAsync(() -> recClient.get(id), pool)      // có thể degrade
    .completeOnTimeout(List.of(), 300, MILLISECONDS)
    .exceptionally(ex -> List.of());

return allOf(user, price, recs)
    .orTimeout(1, SECONDS)                                  // ngân sách tổng
    .thenApply(v -> new Page(user.join(), price.join(), recs.join()));
```

## 2. Vì sao timeout trên CompletableFuture chưa đủ?

`orTimeout` chỉ **hoàn thành future với lỗi**; **thread vẫn bị chiếm** tới khi HTTP call kết thúc. Phải đặt **connect/read timeout ở client** (RestClient, WebClient, Feign), không chỉ ở CF.

## 3. Bảo vệ khỏi nhánh hay treo thế nào?

- **Bulkhead và circuit breaker**: mỗi dependency một pool hoặc `Semaphore` riêng; lỗi hoặc chậm quá ngưỡng thì fail fast. Cơ chế ở câu [Circuit breaker và bulkhead](/interview/microservices/circuit-breaker-bulkhead-cascading-failure/).
- **Retry** chỉ cho lời gọi idempotent và phải nằm trong ngân sách tổng. Cách chia ngân sách qua nhiều service ở câu [Thiết kế timeout cho chuỗi service](/interview/web-api/timeout-budget-sync-service-calls/).
- **Truyền context** (trace id, user) sang thread của pool.
- **Đo latency từng nhánh** để biết nhánh nào làm p99 tăng.

## 4. Java 21+ có cách nào gọn hơn?

- **Virtual thread** với code blocking, cùng thiết kế timeout/bulkhead.
- **Structured concurrency**: nhánh bắt buộc lỗi thì huỷ các nhánh còn lại.

## Câu hỏi nối tiếp

- **Timeout đặt bao nhiêu?** Theo p99 của dependency cộng biên; tổng phải nhỏ hơn timeout của client gọi bạn.
- **Degrade khác fail thế nào?** Degrade trả thiếu dữ liệu, fail trả lỗi; thống nhất với product nhánh nào được degrade.
- **Bẫy:** "`orTimeout` giải phóng thread." Không, nó chỉ ngừng chờ; tài nguyên vẫn bị giữ.
