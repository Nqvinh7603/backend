---
title: "@Async trong Spring có những bẫy nào? Vì sao method @Async vẫn chạy đồng bộ?"
level: mid
access: pro
order: 420
subtopic: async-virtual-threads
tags: [spring, async, proxy]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, threadlocal-leak-context-propagation, executorservice-thread-pool-basics]
---

## Trả lời ngắn

**`@Async` chạy qua proxy**, nên gọi từ chính class đó (`this.method()`) **không qua proxy và chạy đồng bộ**. Nguyên nhân khác: thiếu `@EnableAsync`, method `private`/`final`, hoặc object không phải Spring bean. Method `void` ném exception thì **người gọi không biết**; **transaction và `SecurityContext`** của người gọi **không đi theo** vì chạy trên thread khác.

## 1. Vì sao `@Async` vẫn chạy đồng bộ?

- **Self-invocation** (tự gọi trong class): lời gọi nội bộ bỏ qua proxy. Tách method ra bean khác.
- **Thiếu `@EnableAsync`** trên một `@Configuration`.
- **Method `private`/`final`, class `final`**: CGLIB không override được.
- **Tự `new` object** thay vì để Spring inject.

## 2. Exception đi đâu?

| Kiểu trả về | Lỗi đi đâu |
|---|---|
| `CompletableFuture<T>` | nằm trong future, người gọi xử lý được |
| `void` | `AsyncUncaughtExceptionHandler` |

```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
    public Executor getAsyncExecutor() { /* ThreadPoolTaskExecutor có giới hạn */ }
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("async failed {}", method, ex);
    }
}
```

## 3. Transaction có đi theo không?

Không. Transaction Spring gắn với thread qua **ThreadLocal**.
- Method `@Async` chạy **ngoài transaction** của người gọi.
- Gọi `@Async` bên trong transaction: task có thể **chạy trước khi commit** và đọc dữ liệu chưa có.
- **Sửa**: `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox.

## 4. Chạy trên executor nào?

- Spring Boot (3 và 4) tự tạo `ThreadPoolTaskExecutor`, cấu hình qua `spring.task.execution.*`.
- Bật `spring.threads.virtual.enabled=true` thì dùng virtual thread.
- Nên khai báo **executor riêng có tên, giới hạn**, và `TaskDecorator` để truyền MDC.

## Tóm tắt

- `@Async` cần proxy: không self-invocation, không `private`/`final`.
- Cần `@EnableAsync`.
- `void` thì cấu hình `AsyncUncaughtExceptionHandler`; hoặc trả `CompletableFuture`.
- Transaction và context không đi theo sang thread mới.

## Câu hỏi nối tiếp

- **`@Transactional` và `@Async` trên cùng method?** Một transaction mới mở trên thread async, độc lập với người gọi.
- **Dùng `@Async` cho việc bắt buộc hoàn thành được không?** Không (chuyển tiền, email quan trọng): crash là mất; dùng queue bền vững.
- **Bẫy:** "Đặt `@Async` lên method `private` vẫn chạy async." Proxy không chặn được method private.
