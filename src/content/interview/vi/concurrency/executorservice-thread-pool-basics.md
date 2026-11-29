---
title: "Vì sao dùng thread pool thay vì new Thread()? Executor, ExecutorService và ThreadPoolExecutor khác nhau ra sao?"
level: junior
access: pro
order: 310
subtopic: thread-pools
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future]
---

## Trả lời ngắn

Tạo OS thread **tốn bộ nhớ (~1 MB stack) và thời gian**, và `new Thread()` cho mỗi việc **không có giới hạn**: tải tăng là có thể sập JVM. **Thread pool tái sử dụng một số thread**, có hàng đợi và chính sách từ chối. **`Executor`** chỉ có `execute(Runnable)`; **`ExecutorService`** thêm `submit`, `invokeAll` và quản lý vòng đời; **`ThreadPoolExecutor`** là implementation cụ thể với core/max size, queue, rejection policy.

## 1. Ba interface/class khác gì?

| Kiểu | Có gì |
|---|---|
| `Executor` | `execute(Runnable)` |
| `ExecutorService` | + `submit`, `invokeAll`, `shutdown`, `awaitTermination` |
| `ThreadPoolExecutor` | implementation: core size, max size, queue, `RejectedExecutionHandler` |

## 2. `ThreadPoolExecutor` nhận task theo thứ tự nào?

1. Dưới **core** thread: tạo thread mới.
2. Đủ core: đưa vào **queue**.
3. Queue đầy: tạo thêm thread tới **max**.
4. Vượt max: **reject** (từ chối).

## 3. `execute` và `submit` xử lý exception khác nhau ra sao?

- **`execute`**: exception lan ra, worker chết và tới `UncaughtExceptionHandler` (pool tạo thread mới thay).
- **`submit`**: bắt exception và **cất vào `Future`**; không ai gọi `get()` là lỗi biến mất lặng lẽ.

```java
Future<?> f = pool.submit(() -> { throw new IllegalStateException(); });
f.get();   // ExecutionException, getCause() là IllegalStateException
```

## 4. Tắt pool đúng cách?

| Method | Task mới | Task đang chạy / trong queue |
|---|---|---|
| `shutdown()` | không nhận | chạy hết |
| `shutdownNow()` | không nhận | interrupt task đang chạy, trả danh sách task chưa chạy |

Mẫu chuẩn: `shutdown()` → `awaitTermination(30, SECONDS)` → chưa xong thì `shutdownNow()`. Task không phản hồi interrupt vẫn chạy tiếp. Java 19+: `ExecutorService` là `AutoCloseable`, dùng được try-with-resources.

## Tóm tắt

- Pool = tái dùng thread + hàng đợi + giới hạn.
- Thứ tự: core → queue → max → reject.
- `submit` giấu lỗi trong `Future`; nhớ `get()` hoặc log.
- Tắt: `shutdown` → `awaitTermination` → `shutdownNow`.

## Câu hỏi nối tiếp

- **Thread rảnh có tốn CPU không?** Không: bị park trong `queue.take()`, chỉ tốn bộ nhớ stack. Muốn thu hồi core thread thì `allowCoreThreadTimeOut(true)`.
- **Deploy Spring Boot bị 502?** Thiếu graceful shutdown (`server.shutdown=graceful`) và preStop hợp lý thì request đang chạy bị cắt.
- **Vận hành pool thế nào cho dễ?** Đặt tên thread qua `ThreadFactory` để thread dump dễ đọc; đo queue size, active count.
- **Bẫy:** "`submit` an toàn hơn `execute`." Nó chỉ giấu lỗi vào `Future`; quên `get()` là mất log lỗi.
