---
title: "@Async trong Spring có những bẫy nào? Vì sao method @Async vẫn chạy đồng bộ?"
level: mid
access: pro
order: 130
tags: [spring, async, proxy]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, threadlocal-leak-context-propagation, executorservice-thread-pool-basics]
---

## Trả lời ngắn

`@Async` chạy qua proxy, nên gọi từ chính class đó (`this.method()`) sẽ không qua proxy và chạy đồng bộ. Các nguyên nhân khác: thiếu `@EnableAsync`, method `private`/`final`, hoặc object không phải Spring bean. Method `void` ném exception thì người gọi không biết, lỗi đi tới `AsyncUncaughtExceptionHandler`; transaction và `SecurityContext` của người gọi cũng không đi theo vì chạy trên thread khác.

## Giải thích sâu

**Vì sao chạy đồng bộ**:
- Self-invocation: lời gọi nội bộ bỏ qua proxy. Tách method ra bean khác.
- Thiếu `@EnableAsync` trên một `@Configuration`.
- Method không phải `public` hoặc là `final`, class `final` (CGLIB không override được).
- Tự `new` object thay vì để Spring inject.

**Exception**: với kiểu trả về `CompletableFuture<T>`, lỗi nằm trong future và người gọi xử lý được. Với `void`, cấu hình handler để ít nhất có log và metric:

```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
  public Executor getAsyncExecutor() { /* ThreadPoolTaskExecutor có giới hạn */ }
  public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
    return (ex, method, params) -> log.error("async failed {}", method, ex);
  }
}
```

**Transaction**: transaction Spring gắn với thread qua ThreadLocal, nên method `@Async` chạy ngoài transaction của người gọi. Nếu gọi `@Async` bên trong transaction, task có thể chạy trước khi transaction commit và đọc dữ liệu chưa có. Dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox.

**Executor**: Spring Boot (3 và 4) tự tạo `ThreadPoolTaskExecutor` (cấu hình qua `spring.task.execution.*`); bật `spring.threads.virtual.enabled=true` thì dùng virtual thread. Nên khai báo executor riêng có tên, giới hạn và `TaskDecorator` để truyền MDC.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "`@Transactional` và `@Async` trên cùng method?" → transaction mới được mở trên thread async, độc lập với người gọi.
- Không dùng `@Async` cho việc bắt buộc phải hoàn thành (gửi tiền, gửi email quan trọng): crash là mất. Dùng queue bền vững.
- **Hiểu lầm thường gặp:** đặt `@Async` lên method `private` vẫn chạy async. Proxy không chặn được method private.
