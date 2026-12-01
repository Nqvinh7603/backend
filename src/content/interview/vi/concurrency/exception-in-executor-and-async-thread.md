---
title: "Exception ném trong một thread của executor hoặc trong method @Async thì đi đâu?"
level: mid
access: pro
order: 340
subtopic: thread-pools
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
---

## Trả lời ngắn

Exception **không bay về thread gọi**: nó chỉ sống trong stack của worker ném nó. Nó đi đâu phụ thuộc vào **cách bạn chạy task**.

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

1. `execute()` làm **worker chết** và gọi **`UncaughtExceptionHandler`**: mặc định in ra `System.err`, có thể không vào log.
2. `submit()` **giấu lỗi trong `Future`**: không ai gọi `get()` là mất dấu; `CompletableFuture` cần `exceptionally`/`handle` ở cuối chuỗi.
3. `@Async void` cần **`AsyncUncaughtExceptionHandler`**; task định kỳ phải tự **`try/catch`**, nếu không lịch chạy **dừng hẳn**.

## 1. Vì sao lỗi không về thread gọi?

Mỗi thread có **call stack** (ngăn xếp lời gọi) riêng. Exception chỉ lan ngược được trong stack của thread đã ném nó. Thread gọi đã đi tiếp từ lâu.

## 2. `execute()`, `submit()`, `@Async` khác nhau thế nào?

| Cách chạy | Lỗi đi đâu | Ai thấy |
|---|---|---|
| `execute(Runnable)` | worker chết, gọi `UncaughtExceptionHandler` | mặc định in ra `System.err`, có thể không vào log |
| `submit()` | `FutureTask` bắt mọi `Throwable`, lưu làm kết quả | chỉ khi `get()` (dạng `ExecutionException`) |
| `CompletableFuture` | đi theo chuỗi | `exceptionally`/`handle`/`whenComplete` |
| `@Async void` | `AsyncUncaughtExceptionHandler` | handler bạn cấu hình |
| `@Async` trả future | nằm trong future | người gọi `get()`/`join()` |

Với `submit()`, worker không chết nên `UncaughtExceptionHandler` không bao giờ được gọi: không log, không metric.

## 3. Bắt lỗi đúng chỗ thế nào?

```java
Future<?> f = executor.submit(task);
try { f.get(5, TimeUnit.SECONDS); }
catch (ExecutionException e) { log.error("task failed", e.getCause()); }

CompletableFuture.supplyAsync(this::loadPrice, executor)
    .exceptionally(ex -> { log.error("price failed", ex); return Price.UNKNOWN; });
```

Spring: cài `AsyncConfigurer.getAsyncUncaughtExceptionHandler()` để ghi log cho `@Async void`.

## 4. Còn bẫy nào khác?

- **Self-invocation** (tự gọi trong cùng class): `@Async` không qua proxy, chạy đồng bộ, lỗi ném thẳng về caller.
- **Context mất**: transaction, `SecurityContext`, MDC không tự sang thread mới; log mất correlation ID nếu thiếu `TaskDecorator`.
- **`scheduleAtFixedRate`**: một lần chạy ném exception thì **các lần sau bị huỷ âm thầm**. Luôn bọc thân task bằng `try/catch`.

## Câu hỏi nối tiếp

- **Làm sao không bỏ sót lỗi trên production?** `Thread.setDefaultUncaughtExceptionHandler` ghi vào logger, cộng metric đếm task lỗi để alert.
- **Virtual thread có khác không?** Không, cùng quy tắc. Structured concurrency (`StructuredTaskScope`) gom lỗi subtask về thread cha rõ ràng hơn.
- **Kể thế nào cho ghi điểm?** Một sự cố thật: job đồng bộ dừng mà không ai biết vì lỗi nằm trong `Future` bị bỏ quên.
- **Bẫy:** "Lỗi trong thread con sẽ làm request báo lỗi." Nó chỉ ảnh hưởng thread đó và rất dễ bị nuốt.

::::deep[Cấu hình Spring, trạng thái structured concurrency]
```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
    @Override public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("Async {} failed", method.getName(), ex);
    }
}
```

Structured concurrency vẫn là preview ở Java 25, 26 và 27 ([JEP 505](https://openjdk.org/jeps/505), [JEP 525](https://openjdk.org/jeps/525), [JEP 533](https://openjdk.org/jeps/533)); chính thức ở JDK 28 ([JEP 543](https://openjdk.org/jeps/543)).
::::
