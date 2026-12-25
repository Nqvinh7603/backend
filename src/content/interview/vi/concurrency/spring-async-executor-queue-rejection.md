---
title: "Pool `@Async` đầy hàng đợi hoặc hết thread thì sao? Bạn cấu hình executor thế nào?"
level: mid
access: pro
order: 430
subtopic: async-virtual-threads
tier: extended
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
  wrong:
    - "Queue đã chứa đủ 100 task nên không còn chỗ để chờ."
    - "max là giới hạn cứng, pool không bao giờ tạo thread vượt nó, dù task là loại gì."
    - "Mặc định là `AbortPolicy` nên pool ném lỗi. Muốn thread gọi tự chạy thì phải tự đặt `CallerRunsPolicy`."
---

## Trả lời ngắn

Mặc định pool `@Async` có **queue không giới hạn**: không đầy mà ăn dần bộ nhớ. Đã **giới hạn queue** thì pool đầy sẽ ném **`RejectedExecutionException`**.

```mermaid
flowchart TD
  A["@Async submit"] --> P{"Ít hơn core thread?"}
  P -->|"có"| W["Thread mới chạy luôn"]
  P -->|"không"| Q{"Queue còn chỗ?"}
  Q -->|"còn"| W2["Xếp hàng"]
  Q -->|"đầy"| M{"Ít hơn max thread?"}
  M -->|"có"| W
  M -->|"không"| R["RejectedExecutionException<br/>hoặc policy khác"]
```

**3 ý phải nói:**

1. Boot mặc định 8 thread; phải tự đặt `queue-capacity`.
2. Đầy queue và đủ max thread mới reject.
3. Tách executor cho từng loại việc.

## 1. Cấu hình thực tế?

Giống quầy bán vé: quầy có số nhân viên cố định và hàng chờ dài tối đa; quá đà thì từ chối, không mở thêm quầy vô hạn.

```yaml
spring.task.execution.pool.core-size: 4
spring.task.execution.pool.max-size: 8
spring.task.execution.pool.queue-capacity: 200
```

```java
@Bean(name = "mailExecutor", defaultCandidate = false)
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

Thiếu `defaultCandidate = false` thì khai báo `Executor` riêng làm Boot bỏ pool mặc định, các dòng `spring.task.execution.pool.*` không còn tác dụng.

Proxy/`this` và transaction: xem [bẫy @Async](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).

## 2. Chọn rejection policy thế nào?

| Policy | Khi pool đầy |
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

- **`@Async` trên virtual thread?** `spring.threads.virtual.enabled=true` làm Boot dùng `SimpleAsyncTaskExecutor`, không có pool hay queue; vẫn cần **giới hạn số task đồng thời**.
- **Queue vô hạn (`Integer.MAX_VALUE`)?** OOM khi producer nhanh hơn consumer.
- **Bẫy:** “Thêm `@Async` là không block request.” Request return sớm, nhưng task vẫn có thể bị reject hoặc chết im nếu pool cạn.