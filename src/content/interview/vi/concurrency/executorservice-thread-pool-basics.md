---
title: "Vì sao dùng thread pool thay vì new Thread()? Executor, ExecutorService và ThreadPoolExecutor khác nhau ra sao?"
level: junior
access: pro
order: 310
subtopic: thread-pools
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future, exception-in-executor-and-async-thread]
quiz:
  question: "`ThreadPoolExecutor` có core=2, max=10, queue giới hạn 100. Hai core thread đang bận và task thứ ba tới. Chuyện gì xảy ra?"
  options:
    - "Tạo thread thứ ba ngay vì chưa chạm max=10"
    - "Task bị từ chối vì mọi core thread đều đang bận"
    - "Task vào queue; chỉ khi queue đầy mới tạo thêm thread"
    - "Thread gọi `execute()` tự chạy task đó luôn"
  answer: 2
  why: "Thứ tự là core → queue → max → reject: thread ngoài core chỉ được tạo khi queue đã đầy. Nhiều người tưởng pool tăng lên max trước rồi mới xếp hàng."
---

## Trả lời ngắn

Tạo OS thread **tốn bộ nhớ (~1 MB stack) và thời gian**, `new Thread()` cho mỗi việc lại **không có giới hạn**. **Thread pool tái sử dụng thread**, có hàng đợi và chính sách từ chối.

```mermaid
flowchart TD
  T["Task mới"] --> C{"Dưới core thread?"}
  C -->|"có"| N["Tạo thread mới"]
  C -->|"không"| Q{"Queue còn chỗ?"}
  Q -->|"có"| W["Vào queue chờ"]
  Q -->|"không"| M{"Dưới max thread?"}
  M -->|"có"| N
  M -->|"không"| R["Reject"]
```

**3 ý phải nói:**

1. **`Executor`** chỉ có `execute`; **`ExecutorService`** thêm `submit`, `invokeAll`, `shutdown`; **`ThreadPoolExecutor`** là implementation với core/max, queue, rejection policy.
2. Thứ tự nhận task: **core → queue → max → reject**.
3. `submit` **giấu lỗi trong `Future`** (nhớ `get()` hoặc log); tắt pool: **`shutdown` → `awaitTermination` → `shutdownNow`**.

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

`execute` để exception làm chết worker và tới `UncaughtExceptionHandler`; `submit` **cất exception vào `Future`**, không ai gọi `get()` là lỗi mất lặng lẽ. Chi tiết và cách bắt lỗi đúng chỗ ở câu [Exception trong executor và @Async đi đâu](/interview/concurrency/exception-in-executor-and-async-thread/).

## 4. Tắt pool đúng cách?

| Method | Task mới | Task đang chạy / trong queue |
|---|---|---|
| `shutdown()` | không nhận | chạy hết |
| `shutdownNow()` | không nhận | interrupt task đang chạy, trả danh sách task chưa chạy |

Mẫu chuẩn: `shutdown()` → `awaitTermination(30, SECONDS)` → chưa xong thì `shutdownNow()`. Task không phản hồi interrupt vẫn chạy tiếp. Java 19+: `ExecutorService` là `AutoCloseable`, dùng được try-with-resources.

## Câu hỏi nối tiếp

- **Thread rảnh có tốn CPU không?** Không: bị park trong `queue.take()`, chỉ tốn bộ nhớ stack. Muốn thu hồi core thread thì `allowCoreThreadTimeOut(true)`.
- **Deploy Spring Boot bị 502?** Thiếu graceful shutdown (`server.shutdown=graceful`) và preStop hợp lý thì request đang chạy bị cắt.
- **Vận hành pool thế nào cho dễ?** Đặt tên thread qua `ThreadFactory` để thread dump dễ đọc; đo queue size, active count.
- **Bẫy:** "`submit` an toàn hơn `execute`." Nó chỉ giấu lỗi vào `Future`; quên `get()` là mất log lỗi.
