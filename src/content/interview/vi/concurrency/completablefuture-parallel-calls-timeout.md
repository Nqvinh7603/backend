---
title: "API gọi song song ba service, một cái thỉnh thoảng treo. Bạn thiết kế thế nào?"
level: senior
access: max
order: 450
subtopic: async-virtual-threads
tier: extended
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
  wrong:
    - "`orTimeout` chỉ đặt lỗi vào future. Thread vẫn kẹt trong lời gọi HTTP tới khi nó tự kết thúc."
    - "`CompletableFuture` không interrupt thread nào cả, ngay cả `cancel(true)` cũng không. Socket vẫn mở."
    - "Hết 2 giây là future được hoàn thành bằng lỗi và các bước nối sau chạy ngay, không cần ai gọi `get()`."
---

## Trả lời ngắn

Chạy trên **executor riêng có giới hạn**, đặt **timeout ở HTTP client**, cho **nhánh phụ trả mặc định** khi lỗi, giữ **ngân sách thời gian tổng**.

```mermaid
flowchart TD
  R["Request<br/>ngân sách tổng 2 s"] --> P["Executor riêng có giới hạn"]
  P --> U["user, price: bắt buộc"]
  P --> C["recs: degrade được"]
  U -->|"lỗi hoặc quá hạn"| F["Fail cả request"]
  C -->|"quá 300 ms"| D["Trả list rỗng"]
  U --> M["Gộp thành Page"]
  C --> M
```

**3 ý phải nói:**

1. `orTimeout` không dừng lời gọi bên dưới.
2. Nhánh phụ hỏng thì trả mặc định.
3. Nhánh hay treo cần bulkhead, circuit breaker.

## 1. Code trông thế nào?

Giống gọi đồ ăn ba quán cùng lúc: món chính phải có, món tráng miệng trễ thì bỏ qua, và cả bữa chỉ chờ tối đa 2 giây.

```java
var user = supplyAsync(() -> userApi.get(id), ioPool);
var recs = supplyAsync(() -> recApi.get(id), ioPool)
    .completeOnTimeout(List.of(), 300, MILLISECONDS);   // nhánh phụ: trễ thì rỗng
return user.thenCombine(recs, Page::new).orTimeout(2, SECONDS).join();
```

## 2. Vì sao timeout trên CompletableFuture chưa đủ?

`orTimeout` chỉ đánh dấu future là lỗi; HTTP call vẫn chạy và **giữ thread** tới khi xong. Muốn giải phóng thread phải đặt connect/read timeout ở HTTP client.

## 3. Bảo vệ khỏi nhánh hay treo thế nào?

- **Bulkhead**: pool hoặc `Semaphore` riêng cho dependency đó, treo cũng không ăn hết thread chung.
- **Circuit breaker**: lỗi liên tục thì ngắt, trả lỗi ngay thay vì chờ.
- Log và đo thời gian từng nhánh.

## Câu hỏi nối tiếp

- **Java 21+ có cách gọn hơn?** Virtual thread viết code chặn bình thường; structured concurrency còn là preview ở Java 25.
- **Vì sao không dùng common pool?** Việc I/O chặn sẽ chiếm hết pool dùng chung của cả ứng dụng.
- **Bẫy:** "`orTimeout(2s)` là thread được trả lại sau 2 giây." Chỉ future kết thúc; thread vẫn kẹt trong lời gọi.
