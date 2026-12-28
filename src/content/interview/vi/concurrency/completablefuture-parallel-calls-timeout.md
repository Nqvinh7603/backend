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

Gọi trên executor riêng có giới hạn, đặt timeout ở HTTP client. Nhánh phụ lỗi thì trả giá trị mặc định, cả request có một hạn chung.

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

## 1. Nhánh `recs` trả list rỗng sau 300 ms

Trang sản phẩm cần user, giá và gợi ý mua kèm. Thiếu user hay giá thì không dựng được trang, còn thiếu gợi ý thì trang vẫn dùng được. Vì vậy `recs` lỗi hoặc quá 300 ms là trả list rỗng, và cả trang chờ tối đa 2 giây.

```java
var user  = supplyAsync(() -> userApi.get(id), ioPool);
var price = supplyAsync(() -> priceApi.get(id), ioPool);
var recs  = supplyAsync(() -> recApi.get(id), ioPool)
    .completeOnTimeout(List.of(), 300, MILLISECONDS)   // trễ thì rỗng
    .exceptionally(e -> List.of());                    // lỗi cũng rỗng
return allOf(user, price, recs)
    .thenApply(v -> new Page(user.join(), price.join(), recs.join()))
    .orTimeout(2, SECONDS).join();
```

## 2. `orTimeout` không trả thread về pool

Sau 2 giây, `orTimeout` hoàn thành future bằng `TimeoutException` và người gọi nhận lỗi. Thread trong `ioPool` vẫn kẹt ở lời gọi HTTP, vì `CompletableFuture` không interrupt thread nào. Pool có 20 thread thì 20 lời gọi treo là hết chỗ.

Muốn lấy lại thread, đặt connect timeout và read timeout ngay ở HTTP client, ngắn hơn hạn chung 2 giây.

## 3. Bulkhead và circuit breaker cho service hay treo

Ba service dùng chung một pool thì service treo sẽ chiếm luôn thread của hai service còn lại. Cho nó một pool hoặc `Semaphore` riêng, gọi là bulkhead. Thêm circuit breaker để khi lỗi liên tục, request nhận lỗi ngay thay vì chờ hết timeout. Đo thời gian từng nhánh để biết nhánh nào làm chậm cả trang.

## Câu hỏi nối tiếp

- **Java 21+ có cách gọn hơn?** Virtual thread cho viết code chặn bình thường; structured concurrency còn là preview ở Java 25.
- **Vì sao không dùng common pool?** Cả ứng dụng dùng chung pool đó, vài lời gọi I/O chặn là chiếm hết.
- **Bẫy:** Chỉ đặt `orTimeout(2, SECONDS)` rồi yên tâm thì pool vẫn cạn khi service kia treo. Future kết thúc nhưng thread chưa được trả lại.
