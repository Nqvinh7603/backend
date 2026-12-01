---
title: "Bạn chọn số thread và cấu hình cho một thread pool ở production như thế nào?"
level: mid
access: pro
order: 330
subtopic: thread-pools
tags: [thread-pool, performance, capacity]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread]
related: [executorservice-thread-pool-basics, java-virtual-threads, process-vs-thread-java]
quiz:
  question: "Endpoint nhận 200 req/s, mỗi request giữ connection DB khoảng 50 ms, Hikari có 10 connection. Tăng thread pool từ 15 lên 100 thì sao?"
  options:
    - "Throughput tăng gần 7 lần vì có nhiều thread xử lý song song hơn"
    - "Latency giảm vì việc được chia cho nhiều thread, mỗi thread làm ít hơn"
    - "Gần như không đổi: thread thứ 11 trở đi chỉ chờ connection"
    - "CPU lên 100% vì thread đang chờ I/O vẫn liên tục đốt CPU"
  answer: 2
  why: "Theo Little's Law chỉ cần khoảng 200 × 0,05 = 10 thread bận, và DB chỉ có 10 connection, nên thread thêm chỉ xếp hàng chờ pool. Kích thước pool phải theo tài nguyên phía sau."
---

## Trả lời ngắn

**Việc nặng CPU**: khoảng **số core**; **việc chờ I/O**: theo **Little's Law**, thread ≈ throughput × latency. Con số đó chỉ là **điểm xuất phát**: giới hạn theo **tài nguyên phía sau** và chỉnh bằng load test.

```mermaid
flowchart TD
  K{"Loại việc?"} -->|"nặng CPU"| C["≈ số core, N hoặc N+1"]
  K -->|"chờ I/O"| L["Little's Law<br/>throughput × latency"]
  L --> X["Giới hạn theo DB pool,<br/>rate limit đối tác"]
  C --> T["Load test, đo, chỉnh"]
  X --> T
```

**3 ý phải nói:**

1. Ví dụ **200 req/s × 50 ms = 10** thread bận, dư 50% là 15; nhưng Hikari chỉ **10 connection** thì thread thứ 11 trở đi chỉ đứng chờ.
2. Không dùng `newFixedThreadPool`/`newCachedThreadPool`: dùng **queue có giới hạn** + **rejection policy** rõ ràng, tách **bulkhead** theo loại việc.
3. Trong container coi chừng **CFS throttling**: CPU trung bình thấp mà p99 tăng vọt theo đợt.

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

## Câu hỏi nối tiếp

- **`CallerRunsPolicy` làm gì?** Chạy task trên thread gọi khi pool đầy, tự làm chậm producer: một dạng backpressure.
- **Vì sao tách pool theo dependency?** Để một dependency treo chỉ làm đầy pool của nó.
- **Bẫy:** "Tăng pool size là tăng throughput." Nút thắt là DB thì thêm thread chỉ dời hàng đợi sang chỗ khác và làm DB tệ hơn.
