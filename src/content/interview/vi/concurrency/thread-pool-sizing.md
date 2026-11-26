---
title: "Bạn chọn số thread và cấu hình cho một thread pool ở production như thế nào?"
level: mid
access: pro
order: 110
tags: [thread-pool, performance, capacity]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread]
related: [executorservice-thread-pool-basics, java-virtual-threads, process-vs-thread-java]
---

## Trả lời ngắn

Việc nặng CPU: khoảng số core (N hoặc N+1). Việc chủ yếu chờ I/O: theo công thức `N × (1 + thời gian chờ / thời gian tính)`, hoặc theo Little's Law `thread ≈ throughput × latency`. Con số đó chỉ là điểm xuất phát; phải giới hạn theo tài nguyên phía sau (connection pool DB, rate limit đối tác) và chỉnh bằng load test. Luôn dùng queue có giới hạn và rejection policy rõ ràng.

## Giải thích sâu

Ví dụ: cần 200 req/s, mỗi request chờ DB 50 ms → cần khoảng `200 × 0.05 = 10` thread bận cùng lúc; thêm dư 50% là 15. Nhưng nếu Hikari chỉ có 10 connection thì thread thứ 11 trở đi chỉ đứng chờ connection.

**Vì sao không dùng `Executors.newFixedThreadPool`/`newCachedThreadPool` ở production**:
- `newFixedThreadPool` dùng `LinkedBlockingQueue` không giới hạn: khi quá tải, task dồn vào queue tới OOM và latency tăng vô hạn.
- `newCachedThreadPool` có max thread là `Integer.MAX_VALUE`: tải tăng là tạo hàng nghìn thread, `unable to create native thread`.

```java
new ThreadPoolExecutor(16, 32, 60, SECONDS,
    new ArrayBlockingQueue<>(500),
    namedFactory("report-"),
    new ThreadPoolExecutor.CallerRunsPolicy()); // backpressure
```

**Ảnh hưởng của môi trường**: trong container, `availableProcessors()` theo CPU limit. Pod dùng 40% CPU trung bình nhưng p99 tăng vọt theo đợt thường do CFS throttling: quá nhiều thread cùng chạy dùng hết quota trong một chu kỳ 100 ms và bị đóng băng phần còn lại. Load average cao trên máy nhiều core không đồng nghĩa thiếu CPU vì trên Linux nó tính cả thread chờ I/O (trạng thái D); xem thêm CPU utilization và run queue.

## Mẹo trả lời / Câu hỏi nối tiếp

- Tách pool theo loại việc (bulkhead) để một dependency chậm không chiếm hết thread của cả service.
- Đo: active count, queue size, thời gian task chờ trong queue, số lần reject; cảnh báo theo đó.
- Với I/O-bound trên Java 21, cân nhắc virtual thread và giới hạn đồng thời bằng `Semaphore` thay vì giới hạn số thread.
- **Hiểu lầm thường gặp:** tăng pool size là tăng throughput. Nếu nút thắt là DB, tăng thread chỉ dời hàng đợi sang chỗ khác và làm DB tệ hơn.
