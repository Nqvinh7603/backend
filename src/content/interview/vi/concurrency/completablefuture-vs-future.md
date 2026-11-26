---
title: "Future và CompletableFuture khác nhau thế nào? thenApply, thenCompose và thenApplyAsync dùng khi nào?"
level: mid
access: pro
order: 120
tags: [completablefuture, async]
posts: [completablefuture-va-lap-trinh-bat-dong-bo, executorservice-va-virtual-thread]
related: [completablefuture-parallel-calls-timeout, executorservice-thread-pool-basics, java-virtual-threads]
---

## Trả lời ngắn

`Future` chỉ cho lấy kết quả bằng cách chặn ở `get()`. `CompletableFuture` cho nối bước tiếp theo, gộp nhiều kết quả, xử lý lỗi và timeout mà không chặn thread. `thenApply` là map giá trị, `thenCompose` là flatMap khi hàm trả về một CF khác, còn bản `...Async` đẩy callback sang executor thay vì chạy trên thread vừa hoàn thành bước trước.

## Giải thích sâu

```java
CompletableFuture<Order> order = supplyAsync(() -> repo.find(id), ioPool);
CompletableFuture<Invoice> inv = order
    .thenApply(Order::total)                       // map: T -> U
    .thenCompose(total -> billing.charge(total))   // trả về CF<Invoice>, không phải CF<CF<..>>
    .orTimeout(2, TimeUnit.SECONDS)
    .exceptionally(ex -> Invoice.failed(ex));
```

**Thread nào chạy callback**: `thenApply` chạy trên thread hoàn thành bước trước, hoặc trên thread gọi nếu CF đã xong sẵn. `thenApplyAsync` luôn đưa sang executor truyền vào, mặc định là common pool.

**Không truyền executor thì chạy ở đâu**: `supplyAsync` mặc định dùng `ForkJoinPool.commonPool()`, chung cho cả JVM với số thread khoảng số core − 1, dành cho việc tính toán. Gọi I/O blocking trong đó làm nghẽn mọi CF và `parallelStream` khác. Việc I/O luôn truyền executor riêng có giới hạn. ForkJoinPool dùng work-stealing: mỗi worker có deque riêng, worker rảnh lấy việc từ đuôi deque của worker khác, phù hợp chia nhỏ việc tính toán đệ quy.

**Lỗi**: `join()` ném `CompletionException` (unchecked), `get()` ném `ExecutionException` (checked), cả hai bọc lỗi gốc trong `getCause()`. `exceptionally`/`handle` ở bước sau thường nhận `CompletionException`, nên cần unwrap trước khi kiểm tra kiểu lỗi.

## Mẹo trả lời / Câu hỏi nối tiếp

- `allOf` trả `CF<Void>`, phải `join()` từng CF để lấy kết quả; `anyOf` lấy cái xong đầu tiên.
- `cancel(true)` trên CF không interrupt task đang chạy.
- **Hiểu lầm thường gặp:** `thenApplyAsync` luôn tốt hơn. Nó thêm một lần chuyển thread; chỉ dùng khi callback nặng hoặc không được chạy trên thread hiện tại.
