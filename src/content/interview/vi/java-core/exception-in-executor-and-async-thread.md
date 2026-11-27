---
title: "Exception ném trong một thread của executor hoặc trong method @Async thì đi đâu?"
level: senior
access: pro
order: 320
tags: [exceptions, concurrency, spring]
posts: [exception-trong-java]
related: [java-exception-performance-cost, java-checked-vs-unchecked-exceptions, java-race-condition]
---

## Trả lời ngắn

Nó không lan về thread gọi. Với `execute(Runnable)`, exception làm chết worker thread và đi tới `UncaughtExceptionHandler` (mặc định in ra `System.err`, có thể không vào log). Với `submit()`, exception bị gói vào `Future` và chỉ lộ ra khi gọi `get()` (dưới dạng `ExecutionException`); không ai gọi `get()` thì lỗi biến mất lặng lẽ. Với `@Async` trả `void`, Spring chuyển cho `AsyncUncaughtExceptionHandler`; trả `CompletableFuture` thì lỗi nằm trong future.

## Giải thích sâu

```java
executor.submit(() -> { throw new IllegalStateException("boom"); }); // nuốt mất nếu không get()

Future<?> f = executor.submit(task);
try { f.get(5, TimeUnit.SECONDS); }
catch (ExecutionException e) { log.error("task failed", e.getCause()); }

CompletableFuture.supplyAsync(this::loadPrice, executor)
    .exceptionally(ex -> { log.error("price failed", ex); return Price.UNKNOWN; });
```

Lý do: mỗi thread có call stack riêng, exception chỉ unwind được trong stack của thread ném nó. `FutureTask` (thứ `submit()` tạo ra) bắt mọi `Throwable` trong `run()` và lưu lại làm kết quả, nên worker thread không chết và `UncaughtExceptionHandler` không bao giờ được gọi. Vì vậy với `submit()`, nếu bạn bỏ qua `Future` thì lỗi không để lại dấu vết nào: không log, không metric. Với `CompletableFuture`, lỗi đi theo chuỗi; phải có `exceptionally`, `handle` hoặc `whenComplete` ở cuối chuỗi, nếu không lỗi cũng bị bỏ quên.

Cấu hình cho Spring:

```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
    @Override public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("Async {} failed", method.getName(), ex);
    }
}
```

Các bẫy khác:
- `@Async` gọi từ chính class đó (self-invocation) không qua proxy nên chạy đồng bộ, exception lại ném về caller.
- Transaction và `SecurityContext`/MDC không tự chuyển sang thread mới; log của task mất correlation ID nếu không dùng `TaskDecorator`.
- `ScheduledExecutorService.scheduleAtFixedRate`: một lần chạy ném exception thì các lần sau bị huỷ âm thầm. Luôn bọc thân task bằng `try/catch`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: đặt `Thread.setDefaultUncaughtExceptionHandler` ghi vào logger, và metric đếm task lỗi để alert.
- Virtual thread (Java 21) cũng theo quy tắc này; structured concurrency (`StructuredTaskScope`, vẫn là preview ở Java 25, 26 và 27: [JEP 505](https://openjdk.org/jeps/505), [JEP 525](https://openjdk.org/jeps/525), [JEP 533](https://openjdk.org/jeps/533); chính thức ở JDK 28, [JEP 543](https://openjdk.org/jeps/543)) gom lỗi của subtask về thread cha rõ ràng hơn.
- Kể một sự cố thật (job đồng bộ dừng mà không ai biết) ghi điểm hơn mô tả lý thuyết.
- **Hiểu lầm thường gặp:** "Exception trong thread con sẽ làm request/ứng dụng báo lỗi". Nó chỉ ảnh hưởng thread đó và dễ bị nuốt.
