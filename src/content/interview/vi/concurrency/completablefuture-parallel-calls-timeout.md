---
title: "API gọi song song ba service, một cái thỉnh thoảng treo. Bạn thiết kế thế nào?"
level: senior
access: pro
order: 430
subtopic: async-virtual-threads
tags: [completablefuture, timeout, resilience]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, thread-pool-sizing, java-virtual-threads]
---

## Trả lời ngắn

Dùng **executor riêng có giới hạn**, đặt **timeout ở tầng HTTP client** cho từng nhánh, tách **nhánh bắt buộc** với **nhánh có thể degrade** (trả giá trị mặc định), và có một **ngân sách thời gian tổng** cho cả request. Nhánh hay treo cần **circuit breaker và bulkhead** để không kéo cả service xuống.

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

- **Bulkhead** (vách ngăn): mỗi dependency một pool hoặc `Semaphore` riêng; service treo chỉ làm đầy phần của nó.
- **Circuit breaker** (Resilience4j): tỉ lệ lỗi/chậm vượt ngưỡng thì fail fast, không chờ thêm.
- **Retry**: chỉ cho lời gọi idempotent, có backoff, nằm trong ngân sách tổng.
- **Truyền context** (trace id, user) sang thread của pool.
- **Đo latency từng nhánh** để biết nhánh nào làm p99 tăng.

## 4. Java 21+ có cách nào gọn hơn?

- **Virtual thread** với code blocking, cùng thiết kế timeout/bulkhead.
- **Structured concurrency**: nhánh bắt buộc lỗi thì huỷ các nhánh còn lại.

## Tóm tắt

- Executor riêng có giới hạn; timeout ở HTTP client cho từng nhánh.
- Tách nhánh bắt buộc và nhánh degrade được.
- Ngân sách thời gian tổng cho cả request.
- Bulkhead + circuit breaker cho dependency hay treo.

## Câu hỏi nối tiếp

- **Timeout đặt bao nhiêu?** Theo p99 của dependency cộng biên; tổng phải nhỏ hơn timeout của client gọi bạn.
- **Degrade khác fail thế nào?** Degrade trả thiếu dữ liệu, fail trả lỗi; thống nhất với product nhánh nào được degrade.
- **Bẫy:** "`orTimeout` giải phóng thread." Không, nó chỉ ngừng chờ; tài nguyên vẫn bị giữ.
