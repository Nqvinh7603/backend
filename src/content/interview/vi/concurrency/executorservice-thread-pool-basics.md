---
title: "Vì sao dùng thread pool thay vì new Thread()? Executor, ExecutorService và ThreadPoolExecutor khác nhau ra sao?"
level: junior
access: pro
order: 40
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future]
---

## Trả lời ngắn

Tạo OS thread tốn bộ nhớ (~1 MB stack) và thời gian, và `new Thread()` cho mỗi việc không có giới hạn nên tải tăng là có thể sập JVM. Thread pool tái sử dụng một số thread, có hàng đợi và chính sách từ chối. `Executor` chỉ có `execute(Runnable)`; `ExecutorService` thêm `submit`, `invokeAll` và quản lý vòng đời; `ThreadPoolExecutor` là implementation cụ thể với core/max size, queue và rejection policy.

## Giải thích sâu

**`execute` vs `submit` khi task ném exception**: `execute` để exception lan ra, thread worker chết và tới `UncaughtExceptionHandler` (pool tạo thread mới thay). `submit` bắt exception và cất vào `Future`; nếu không ai gọi `get()` thì lỗi biến mất lặng lẽ.

```java
Future<?> f = pool.submit(() -> { throw new IllegalStateException(); });
f.get(); // ExecutionException, getCause() là IllegalStateException
```

**`shutdown()` vs `shutdownNow()`**: `shutdown` ngừng nhận task mới nhưng chạy hết task đang chạy và trong queue. `shutdownNow` interrupt các thread đang chạy và trả về danh sách task chưa chạy; task không phản hồi interrupt vẫn chạy tiếp. Mẫu chuẩn: `shutdown()` → `awaitTermination(30, SECONDS)` → nếu chưa xong thì `shutdownNow()`. Java 19+ có `ExecutorService` là `AutoCloseable`, dùng được try-with-resources.

**Thread rảnh có tốn CPU không?** Không: thread rảnh bị park trong `queue.take()`, không chiếm CPU, chỉ tốn bộ nhớ stack. Pool giữ core thread để không mất chi phí tạo lại khi có việc; muốn thu hồi thì `allowCoreThreadTimeOut(true)`.

Trong Spring Boot, khi deploy mà không bật graceful shutdown (`server.shutdown=graceful`) và không cấu hình preStop hợp lý, request đang chạy bị cắt và gây 502.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Thứ tự ThreadPoolExecutor nhận task?" → dưới core thì tạo thread; đủ core thì vào queue; queue đầy mới tạo thêm tới max; vượt max thì reject.
- Ý ghi điểm: đặt tên thread qua `ThreadFactory` để thread dump dễ đọc, và đo queue size, active count.
- **Hiểu lầm thường gặp:** `submit` an toàn hơn `execute`. Nó chỉ giấu lỗi vào `Future`; quên `get()` là mất log lỗi.
