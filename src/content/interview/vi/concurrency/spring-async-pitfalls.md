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

`@Async` chạy nhờ proxy bọc quanh bean. Gọi `this.method()` thì không qua proxy nên chạy đồng bộ. Lỗi và transaction cũng không đi theo sang thread mới.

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

## 1. Gọi qua `this` làm `@Async` chạy đồng bộ

Nếu `@Async` có tác dụng, tên thread phải là `task-1`, tiền tố mặc định của Spring Boot. Log vẫn ghi tên thread của Tomcat như `http-nio-8080-exec-1` nghĩa là mail đang gửi ngay trong request, và người dùng đang phải chờ.

```java
public void placeOrder() { this.sendEmail(); }   // không qua proxy: chạy đồng bộ
@Async public void sendEmail() { ... }
// sửa: tách sendEmail sang EmailService và inject vào
```

Tách rồi mà vẫn đồng bộ thì kiểm tiếp: đã có `@EnableAsync` chưa, bean có do Spring tạo không, method có `private`, `static` hay `final` không.

## 2. Xử lý exception trong method `@Async`

Với method `void`, exception rơi vào `AsyncUncaughtExceptionHandler`, mặc định chỉ ghi một dòng log. Người gọi không nhận được lỗi, nên mail hỏng mà API vẫn trả 200. Cần biết kết quả thì trả `CompletableFuture<T>`; còn không thì tự viết handler để đếm lỗi và cảnh báo.

## 3. Chạy `@Async` sau khi transaction commit

`placeOrder()` lưu đơn rồi gọi `emailService.sendEmail(orderId)` khi transaction còn mở. Thread kia không dùng chung transaction, nên tìm đơn có thể không thấy. Phát event rồi nghe bằng `@TransactionalEventListener(phase = AFTER_COMMIT)` thì mail chỉ gửi sau khi commit. App chết đúng lúc đó vẫn mất mail; việc không được phép mất thì dùng outbox.

## Câu hỏi nối tiếp

- **Chạy trên executor nào?** Spring Boot cấu hình sẵn `ThreadPoolTaskExecutor`; nên đặt pool riêng có giới hạn cho từng loại việc.
- **`SecurityContext` có sang thread mới không?** Không tự sang; dùng `DelegatingSecurityContextAsyncTaskExecutor`.
- **Bẫy:** Đổi kiểu trả về từ `void` sang `CompletableFuture` để "cho nó async". Method `void` vẫn async được; còn gọi qua `this` thì đổi kiểu gì cũng vẫn đồng bộ.
