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
  wrong:
    - "`@Transactional` là chuyện transaction DB, không liên quan tới việc method chạy trên thread nào."
    - "Method `void` vẫn chạy async được. Kiểu trả về chỉ quyết định người gọi có lấy được kết quả và lỗi hay không."
    - "Executor chỉ có một thread thì task xếp hàng, còn người gọi vẫn được trả về ngay chứ không phải chờ."
---

## Trả lời ngắn

**`@Async` chạy qua proxy**: gọi `this.method()` trong cùng class **không qua proxy nên chạy đồng bộ**. Lỗi của method `void` **người gọi không biết**, và **transaction không đi theo**.

```mermaid
flowchart TD
  C["Bean khác gọi"] --> P["Proxy @Async"]
  P -->|"submit"| E["Executor<br/>thread khác"]
  S["this.method trong class"] -->|"bỏ qua proxy"| D["Chạy đồng bộ"]
  E --> X["Không có transaction,<br/>context của người gọi"]
```

**3 ý phải nói:**

1. Gọi qua bean khác, không gọi `this`.
2. `void` cần `AsyncUncaughtExceptionHandler`.
3. Task có thể chạy trước khi commit.

## 1. Vì sao `@Async` vẫn chạy đồng bộ?

Giống gửi thư qua bưu điện (proxy) thì mới có người chuyển giúp; tự đưa tay cho người ngồi cạnh thì không qua bưu điện.

```java
public void placeOrder() { this.sendEmail(); }   // không qua proxy: chạy đồng bộ
@Async public void sendEmail() { ... }
// sửa: tách sendEmail sang EmailService và inject vào
```

Ngoài ra method không được `private`, `static` hay `final`, bean do Spring tạo, và có `@EnableAsync`.

## 2. Exception đi đâu?

- Method `void`: lỗi vào `AsyncUncaughtExceptionHandler`, mặc định chỉ log.
- Muốn người gọi xử lý lỗi thì trả `CompletableFuture<T>`.

## 3. Transaction có đi theo không?

Không. Task chạy trên thread khác, có thể chạy **trước khi transaction commit** nên không thấy dữ liệu mới. Dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox.

## Câu hỏi nối tiếp

- **Chạy trên executor nào?** Spring Boot cấu hình sẵn `ThreadPoolTaskExecutor`; nên đặt pool riêng có giới hạn cho từng loại việc.
- **`SecurityContext` có sang thread mới không?** Không tự sang; dùng `DelegatingSecurityContextAsyncTaskExecutor`.
- **Bẫy:** "Method `void` không chạy async được." Nó vẫn async, chỉ là người gọi không thấy lỗi.
