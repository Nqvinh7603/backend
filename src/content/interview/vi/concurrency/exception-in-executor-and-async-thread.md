---
title: "Exception ném trong một thread của executor hoặc trong method @Async thì đi đâu?"
level: mid
access: pro
order: 350
subtopic: thread-pools
tier: extended
tags: [exceptions, concurrency, spring]
posts: [exception-trong-java]
related: [java-exception-performance-cost, java-checked-vs-unchecked-exceptions, java-race-condition]
quiz:
  question: "`executor.submit(() -> { throw new IllegalStateException(); })` và không ai gọi `get()` trên `Future` trả về. Exception đi đâu?"
  options:
    - "Ném ngược về thread đã gọi `submit()`"
    - "Nằm im trong `Future`: không log, không ai biết"
    - "Vào `UncaughtExceptionHandler` và worker chết"
    - "Spring tự bắt và ghi log ở mức ERROR"
  answer: 1
  why: "`submit()` bọc task, bắt exception và cất vào `Future`; chỉ `get()` mới ném lại. Đường `UncaughtExceptionHandler` là của `execute()`, không phải `submit()`."
  wrong:
    - "Task chạy trên thread của pool, còn `submit()` đã trả về từ trước. Exception không nhảy sang thread gọi được."
    - "Đó là đường đi của `execute()`. Với `submit()`, `FutureTask` đã bắt exception nên worker vẫn sống."
    - "Đây là `ExecutorService` thuần của JDK, Spring không đứng giữa để bắt hay log gì."
---

## Trả lời ngắn

Exception **không bay về thread gọi**: nó chỉ ở trong thread chạy task. Nó đi đâu phụ thuộc vào **cách bạn chạy task**.

```mermaid
flowchart TD
  T["Task ném exception"] --> X["execute"]
  T --> S["submit"]
  T --> A["@Async void"]
  X --> U["Worker chết<br/>UncaughtExceptionHandler"]
  S --> F["Giấu trong Future<br/>chỉ thấy khi get"]
  A --> H["AsyncUncaughtExceptionHandler"]
```

**3 ý phải nói:**

1. `execute()`: thread chết, lỗi in ra `System.err`.
2. `submit()`: lỗi nằm im trong `Future`.
3. Task định kỳ ném lỗi là dừng lịch chạy.

## 1. Vì sao lỗi không về thread gọi?

Giống giao việc cho shipper: shipper làm rơi hàng thì lỗi xảy ra ở chỗ shipper, bạn chỉ biết nếu hỏi lại hoặc shipper báo về.

## 2. Các cách chạy khác nhau thế nào?

| Cách chạy | Lỗi đi đâu |
|---|---|
| `execute()` | `UncaughtExceptionHandler`, mặc định in ra `System.err`, có thể không vào log |
| `submit()` | cất trong `Future`, chỉ `get()` mới ném lại |
| `CompletableFuture` | trong future, cần `exceptionally`/`handle` |
| `@Async void` | `AsyncUncaughtExceptionHandler` |

## 3. Bắt lỗi đúng chỗ thế nào?

```java
executor.submit(() -> {
    try { job.run(); }
    catch (Exception e) { log.error("job failed", e); }   // tự log trong task
});
```

Task định kỳ (`scheduleAtFixedRate`) luôn bọc `try/catch`, nếu không một lần lỗi làm các lần sau không chạy nữa.

## Câu hỏi nối tiếp

- **Đặt handler cho pool thế nào?** Dùng `ThreadFactory` gán `UncaughtExceptionHandler` có log.
- **`CompletableFuture` không ai đọc thì sao?** Lỗi mất dấu, phải gắn `whenComplete` để log.
- **Bẫy:** "`submit()` lỗi sẽ vào `UncaughtExceptionHandler`." Đó là đường của `execute()`; `submit()` giấu lỗi trong `Future`.
