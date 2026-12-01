---
title: "@Async trong Spring có những bẫy nào? Vì sao method @Async vẫn chạy đồng bộ?"
level: mid
access: pro
order: 420
subtopic: async-virtual-threads
tags: [spring, async, proxy]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, threadlocal-leak-context-propagation, executorservice-thread-pool-basics, exception-in-executor-and-async-thread, transactional-self-invocation-rollback-rules]
quiz:
  question: "Trong `OrderService`, `placeOrder()` gọi `this.sendEmail()` có `@Async`, và `@EnableAsync` đã bật. Email vẫn gửi đồng bộ. Vì sao?"
  options:
    - "Thiếu `@Transactional` nên Spring không tạo thread mới"
    - "Method `@Async` phải trả `CompletableFuture` mới chạy async"
    - "Executor mặc định chỉ có một thread nên người gọi phải chờ"
    - "Gọi qua `this` không đi qua proxy nên `@Async` bị bỏ qua"
  answer: 3
  why: "`@Async` chạy nhờ proxy bao quanh bean; gọi `this.method()` trong cùng class đi thẳng vào object gốc. Method `void` vẫn chạy async được, chỉ là người gọi không thấy lỗi của nó."
---

## Trả lời ngắn

**`@Async` chạy qua proxy**: gọi `this.method()` trong cùng class **không qua proxy nên chạy đồng bộ**. Khi chạy được rồi, lỗi của method `void` **người gọi không biết**, và **transaction, `SecurityContext`** của người gọi không đi theo sang thread mới.

```mermaid
flowchart TD
  C["Bean khác gọi"] --> P["Proxy @Async"]
  P -->|"submit"| E["Executor<br/>thread khác"]
  S["this.method trong class"] -->|"bỏ qua proxy"| D["Chạy đồng bộ"]
  E --> X["Không có transaction,<br/>context của người gọi"]
```

**3 ý phải nói:**

1. Cần **proxy**: không self-invocation, không `private`/`final`, phải có **`@EnableAsync`** và object là **Spring bean** (không tự `new`).
2. `void` thì cấu hình **`AsyncUncaughtExceptionHandler`**, hoặc trả **`CompletableFuture`** để người gọi xử lý lỗi.
3. **Transaction không đi theo**: gọi trong transaction thì task có thể chạy **trước khi commit**; dùng `@TransactionalEventListener(AFTER_COMMIT)` hoặc outbox.

## 1. Vì sao `@Async` vẫn chạy đồng bộ?

`@Async` chạy qua **proxy** như `@Transactional`: gọi `this.method()` trong cùng class, hoặc method `private`/`final`, thì proxy không chặn được và method chạy đồng bộ. Sửa bằng cách tách method sang bean khác. Cơ chế proxy giải thích ở câu [Cạm bẫy của @Transactional](/interview/transactions/transactional-self-invocation-rollback-rules/).

Riêng `@Async` còn hai lý do hay gặp:
- **Thiếu `@EnableAsync`** trên một `@Configuration`.
- **Tự `new` object** thay vì để Spring inject.

## 2. Exception đi đâu?

Trả `CompletableFuture<T>` thì lỗi nằm trong future, người gọi xử lý được. Trả `void` thì lỗi đi tới `AsyncUncaughtExceptionHandler`, nên cấu hình nó qua `AsyncConfigurer` để ít nhất có log. Chi tiết ở câu [Exception trong executor và @Async đi đâu](/interview/concurrency/exception-in-executor-and-async-thread/).

## 3. Transaction có đi theo không?

Không. Transaction Spring gắn với thread qua **ThreadLocal**.
- Method `@Async` chạy **ngoài transaction** của người gọi.
- Gọi `@Async` bên trong transaction: task có thể **chạy trước khi commit** và đọc dữ liệu chưa có.
- **Sửa**: `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox.

## 4. Chạy trên executor nào?

- Spring Boot (3 và 4) tự tạo `ThreadPoolTaskExecutor`, cấu hình qua `spring.task.execution.*`.
- Bật `spring.threads.virtual.enabled=true` thì dùng virtual thread.
- Nên khai báo **executor riêng có tên, giới hạn**, và `TaskDecorator` để truyền MDC.

## Câu hỏi nối tiếp

- **`@Transactional` và `@Async` trên cùng method?** Một transaction mới mở trên thread async, độc lập với người gọi.
- **Dùng `@Async` cho việc bắt buộc hoàn thành được không?** Không (chuyển tiền, email quan trọng): crash là mất; dùng queue bền vững.
- **Bẫy:** "Đặt `@Async` lên method `private` vẫn chạy async." Proxy không chặn được method private.
