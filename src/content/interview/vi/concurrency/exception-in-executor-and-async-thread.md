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

Exception không quay về thread gọi. `execute()` đưa nó cho `UncaughtExceptionHandler`, `submit()` cất nó trong `Future`, còn `@Async void` có handler riêng của Spring.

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

1. `execute()`: worker chết, lỗi in ra `System.err`.
2. `submit()`: lỗi nằm im trong `Future`.
3. `scheduleAtFixedRate` gặp lỗi là dừng lịch chạy.

## 1. `submit()` trả về trước khi task ném exception

Job gửi báo cáo không chạy xong mà log không có dòng lỗi nào. Mở code ra thấy `executor.submit(...)`, và không ai gọi `get()` trên `Future` trả về.

Lúc task ném exception, thread gọi đã đi tiếp từ trước, nên `try/catch` đặt quanh `submit()` không bắt được gì. Exception chỉ đi ngược lên stack của thread đang chạy task. Nó dừng ở đâu tuỳ cách bạn giao task:

| Cách chạy | Lỗi đi đâu |
|---|---|
| `execute()` | `UncaughtExceptionHandler`, mặc định in ra `System.err`, có thể không vào file log |
| `submit()` | cất trong `Future`, chỉ `get()` mới ném lại |
| `CompletableFuture` | trong future, cần `exceptionally`/`handle` |
| `@Async void` | `AsyncUncaughtExceptionHandler`, mặc định ghi log ERROR |

## 2. Bắt và log exception ngay trong task

```java
executor.submit(() -> {
    try { job.run(); }
    catch (Exception e) { log.error("job failed", e); }   // tự log trong task
});
```

Cách này chạy đúng với mọi dòng trong bảng. Với `scheduleAtFixedRate` thì nó là bắt buộc: chỉ một lần ném exception là các lần sau không chạy nữa, và cũng không có log. `@Scheduled` của Spring thì khác, mặc định nó log lỗi rồi vẫn chạy lần kế tiếp.

## Câu hỏi nối tiếp

- **Đặt handler cho cả pool thế nào?** Dùng `ThreadFactory` gán `UncaughtExceptionHandler` có log. Handler này chỉ có tác dụng với `execute()`.
- **`CompletableFuture` không ai đọc thì sao?** Lỗi mất dấu, nên gắn `whenComplete` để log.
- **Bẫy:** Đổi `execute()` sang `submit()` mà không đọc `Future` thì `UncaughtExceptionHandler` không còn được gọi. Lỗi biến mất khỏi log dù task vẫn hỏng như cũ.
