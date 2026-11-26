---
title: "API gọi song song ba service, một cái thỉnh thoảng treo. Bạn thiết kế thế nào?"
level: senior
access: pro
order: 150
tags: [completablefuture, timeout, resilience]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, thread-pool-sizing, java-virtual-threads]
---

## Trả lời ngắn

Dùng executor riêng có giới hạn, đặt timeout ở tầng HTTP client cho từng nhánh, tách nhánh bắt buộc với nhánh có thể degrade (trả giá trị mặc định), và có một ngân sách thời gian tổng cho cả request. Nhánh hay treo cần circuit breaker và bulkhead để không kéo cả service xuống.

## Giải thích sâu

```java
var user  = supplyAsync(() -> userClient.get(id), pool);            // bắt buộc
var price = supplyAsync(() -> priceClient.get(id), pool);           // bắt buộc
var recs  = supplyAsync(() -> recClient.get(id), pool)              // có thể degrade
    .completeOnTimeout(List.of(), 300, MILLISECONDS)
    .exceptionally(ex -> List.of());

return allOf(user, price, recs)
    .orTimeout(1, SECONDS)                   // ngân sách tổng
    .thenApply(v -> new Page(user.join(), price.join(), recs.join()));
```

Các điểm cần nói:
- **Timeout trên CF không huỷ được lời gọi bên dưới**: `orTimeout` chỉ hoàn thành future với lỗi, thread vẫn bị chiếm đến khi HTTP call kết thúc. Vì vậy phải đặt connect/read timeout ở client (RestClient, WebClient, Feign), không chỉ ở CF.
- **Bulkhead**: mỗi dependency một pool hoặc `Semaphore` riêng; service treo chỉ làm đầy phần của nó.
- **Circuit breaker** (Resilience4j): khi tỉ lệ lỗi/chậm vượt ngưỡng thì fail fast, không chờ thêm.
- **Retry** chỉ cho lời gọi idempotent, có backoff và nằm trong ngân sách tổng.
- Truyền context (trace id, user) sang thread của pool.
- Đo latency từng nhánh để biết nhánh nào làm p99 tăng.

Trên Java 21+, cùng thiết kế có thể viết bằng virtual thread với code blocking, hoặc structured concurrency để nhánh bắt buộc lỗi thì huỷ nhánh còn lại.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Timeout bao nhiêu?" → dựa trên p99 của dependency cộng biên, và tổng phải nhỏ hơn timeout của client gọi bạn.
- Ý ghi điểm: phân biệt rõ degrade (trả thiếu dữ liệu) và fail (trả lỗi), thống nhất với product.
- **Hiểu lầm thường gặp:** `orTimeout` giải phóng thread. Không, nó chỉ ngừng chờ; tài nguyên vẫn bị giữ.
