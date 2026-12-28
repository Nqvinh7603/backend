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

Pool `@Async` mặc định có queue không giới hạn, nên không đầy mà ăn dần bộ nhớ. Đã giới hạn queue thì pool đầy sẽ ném `RejectedExecutionException`.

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

1. Boot mặc định 8 thread; tự đặt `queue-capacity`.
2. Đầy queue và đủ max thread mới reject.
3. Tách executor cho từng loại việc.

## 1. Core 4, max 8, queue 200: task thứ 209 bị từ chối

```yaml
spring.task.execution.pool.core-size: 4
spring.task.execution.pool.max-size: 8
spring.task.execution.pool.queue-capacity: 200
```

Giả sử chưa task nào xong. Bốn task đầu có thread ngay, 200 task sau vào queue. Queue đầy rồi pool mới tạo thêm thread cho task 205 tới 208. Task 209 bị từ chối, và exception ném ra ngay tại chỗ gọi method `@Async`.

## 2. Executor riêng cho việc gửi mail

Mail server chậm thì chỉ pool của mail đầy, các việc nền khác vẫn chạy.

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

Thiếu `defaultCandidate = false` thì Boot bỏ pool mặc định, các dòng `spring.task.execution.pool.*` hết tác dụng. Lỗi do proxy và transaction: xem [bẫy @Async](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).

## 3. Rejection policy khi pool đầy

| Policy | Khi pool đầy |
|---|---|
| `AbortPolicy` (mặc định) | Ném `RejectedExecutionException` |
| `CallerRunsPolicy` | Thread gọi tự chạy task (làm chậm request) |
| `DiscardPolicy` | Bỏ task im lặng |

Thanh toán hay gửi mail thì đừng dùng `DiscardPolicy`. Lưu việc cần làm vào DB trước để còn chạy lại.

## 4. Theo dõi queue và tắt pool trên prod

Micrometer đo sẵn số thread đang chạy và độ dài queue; số lần reject thì tự đếm trong `RejectedExecutionHandler`. Khi tắt ứng dụng, task trong queue có thể bị bỏ nếu chưa bật `await-termination`, xem [graceful shutdown](https://steelreed.com/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/). Lỗi trong task: xem [exception đi đâu](https://steelreed.com/interview/concurrency/exception-in-executor-and-async-thread/).

## Câu hỏi nối tiếp

- **`@Async` trên virtual thread?** `spring.threads.virtual.enabled=true` làm Boot dùng `SimpleAsyncTaskExecutor`, không pool, không queue. Vẫn cần đặt `spring.task.execution.simple.concurrency-limit`.
- **Queue vô hạn có hại gì?** Task vào nhanh hơn xử lý thì hết heap, và `max-size` không bao giờ được dùng tới.
- **Bẫy:** Gắn `@Async` rồi nghĩ request không thể lỗi vì mail. Pool đầy thì exception ném ngay trong request, không bắt là người dùng nhận 500.
