---
title: "Bạn chọn số thread và cấu hình cho một thread pool ở production như thế nào?"
level: mid
access: pro
order: 330
subtopic: thread-pools
tags: [thread-pool, performance, capacity]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread]
related: [executorservice-thread-pool-basics, java-virtual-threads, process-vs-thread-java]
---

## Trả lời ngắn

**Việc nặng CPU**: khoảng **số core** (N hoặc N+1). **Việc chủ yếu chờ I/O**: `N × (1 + thời gian chờ / thời gian tính)`, hoặc theo **Little's Law**: thread ≈ throughput × latency. Con số đó chỉ là **điểm xuất phát**: phải giới hạn theo **tài nguyên phía sau** (connection pool DB, rate limit đối tác) và chỉnh bằng load test. Luôn dùng **queue có giới hạn** và **rejection policy** rõ ràng.

## 1. Tính thử một ví dụ?

- Cần **200 req/s**, mỗi request chờ DB **50 ms**.
- Thread bận cùng lúc ≈ `200 × 0,05 = 10`; thêm dư 50% là **15**.
- Nhưng Hikari chỉ có **10 connection** thì thread thứ 11 trở đi **chỉ đứng chờ connection**.

## 2. Vì sao không dùng `Executors.newFixedThreadPool`/`newCachedThreadPool`?

| Factory | Vấn đề | Hậu quả khi quá tải |
|---|---|---|
| `newFixedThreadPool` | `LinkedBlockingQueue` không giới hạn | task dồn vào queue tới OOM, latency tăng vô hạn |
| `newCachedThreadPool` | max thread `Integer.MAX_VALUE` | hàng nghìn thread, `unable to create native thread` |

```java
new ThreadPoolExecutor(16, 32, 60, SECONDS,
    new ArrayBlockingQueue<>(500),
    namedFactory("report-"),
    new ThreadPoolExecutor.CallerRunsPolicy());   // backpressure
```

## 3. Container ảnh hưởng thế nào?

- **`availableProcessors()`** theo CPU limit của container.
- **CPU trung bình 40% mà p99 tăng vọt theo đợt**: thường do **CFS throttling**: quá nhiều thread cùng chạy dùng hết quota trong một chu kỳ 100 ms, bị đóng băng phần còn lại.
- **Load average cao** trên Linux không đồng nghĩa thiếu CPU: nó tính cả thread chờ I/O (trạng thái D); xem thêm CPU utilization và run queue.

## 4. Vận hành pool thế nào?

- **Bulkhead**: tách pool theo loại việc, một dependency chậm không chiếm hết thread.
- **Đo**: active count, queue size, thời gian chờ trong queue, số lần reject; cảnh báo theo đó.
- **Java 21, I/O-bound**: cân nhắc virtual thread, giới hạn đồng thời bằng `Semaphore` thay vì số thread.

## Tóm tắt

- CPU-bound: ~số core. I/O-bound: Little's Law.
- Giới hạn theo tài nguyên phía sau (DB pool, rate limit).
- Không dùng factory không giới hạn; queue bounded + rejection policy.
- Container: coi chừng CFS throttling.

## Câu hỏi nối tiếp

- **`CallerRunsPolicy` làm gì?** Chạy task trên thread gọi khi pool đầy, tự làm chậm producer: một dạng backpressure.
- **Vì sao tách pool theo dependency?** Để một dependency treo chỉ làm đầy pool của nó.
- **Bẫy:** "Tăng pool size là tăng throughput." Nút thắt là DB thì thêm thread chỉ dời hàng đợi sang chỗ khác và làm DB tệ hơn.
