---
title: "Pool `@Async` đầy hàng đợi hoặc hết thread thì sao? Bạn cấu hình executor thế nào?"
level: mid
access: pro
order: 430
subtopic: async-virtual-threads
tags: [spring, async, thread-pool, rejection]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, thread-pool-sizing, exception-in-executor-and-async-thread, spring-boot-graceful-shutdown-what-it-waits-for]
quiz:
  question: "`ThreadPoolTaskExecutor` có core=2, max=2, queue=100, policy mặc định `AbortPolicy`. Đã có 102 task `@Async` đang chờ/chạy. Task thứ 103 được submit thì sao?"
  options:
    - "Chờ trong hàng đợi cho đến khi có thread rảnh"
    - "Tạo thêm thread vượt max vì `@Async` là nền"
    - "Ném `RejectedExecutionException` ngay"
    - "Chạy đồng bộ trên thread gọi (CallerRunsPolicy mặc định)"
  answer: 2
  why: "Hai thread đang làm, 100 task trong queue: pool đã đầy. `AbortPolicy` là mặc định của `ThreadPoolExecutor`, không phải CallerRuns. CallerRuns chỉ khi bạn đặt policy đó."
---

## Trả lời ngắn

`@Async` dùng pool có **queue giới hạn**; đầy thì **`RejectedExecutionException`** nếu không đổi policy.

```mermaid
flowchart TD
  A["submit"] --> Q{"Queue đầy?"}
  Q -->|"có"| R["Reject / CallerRuns"]
  Q -->|"không"| W["Chạy hoặc xếp hàng"]
```

**3 ý phải nói:**

1. Mặc định Boot: pool giới hạn + queue; không phải thread vô hạn.
2. Queue đầy → reject hoặc chạy trên thread gọi tùy policy.
3. Tách executor (email, báo cáo…) để một luồng nghẽn không kéo sập cả app.

## 1. Cấu hình thực tế?

Giống quầy bán vé: quầy có số nhân viên cố định và hàng chờ dài tối đa; quá đà thì từ chối, không mở thêm quầy vô hạn.

```yaml
spring.task.execution.pool.core-size: 4
spring.task.execution.pool.max-size: 8
spring.task.execution.pool.queue-capacity: 200
```

```java
@Bean(name = "mailExecutor")
Executor mailExecutor() {
  ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();
  ex.setCorePoolSize(2);
  ex.setMaxPoolSize(4);
  ex.setQueueCapacity(50);
  ex.setThreadNamePrefix("mail-");
  ex.initialize();
  return ex;
}
@Async("mailExecutor")
public void sendReceipt(...) { ... }
```

Proxy/`this` và transaction: xem [bẫy @Async](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).

## 2. Chọn rejection policy thế nào?

| Policy | Khi queue đầy |
|---|---|
| `AbortPolicy` (mặc định) | Ném `RejectedExecutionException` |
| `CallerRunsPolicy` | Thread gọi tự chạy task (làm chậm request) |
| `DiscardPolicy` | Bỏ task im lặng |

Thanh toán / gửi mail: **không discard**; log + metric + fallback (queue bền).

## 3. Prod cần theo dõi gì?

- Active count, queue size, số lần reject (Micrometer trên `ThreadPoolTaskExecutor`).
- Graceful shutdown: task trong queue có thể bị bỏ nếu không bật `await-termination`; xem [graceful shutdown](https://steelreed.com/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).
- Exception trên thread async: [exception đi đâu](https://steelreed.com/interview/concurrency/exception-in-executor-and-async-thread/).

## Câu hỏi nối tiếp

- **`@Async` trên virtual thread?** Spring 6.1+ có thể gắn `SimpleAsyncTaskScheduler`/VT executor; vẫn cần giới hạn **đồng thời**, không chỉ số thread.
- **Queue vô hạn (`Integer.MAX_VALUE`)?** OOM khi producer nhanh hơn consumer.
- **Bẫy:** “Thêm `@Async` là không block request.” Request return sớm, nhưng task vẫn có thể bị reject hoặc chết im nếu pool cạn.