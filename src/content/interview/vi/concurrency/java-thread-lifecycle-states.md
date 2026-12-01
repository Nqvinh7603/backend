---
title: "Thread trong Java có những trạng thái nào? start() khác run() thế nào?"
level: junior
access: free
order: 120
subtopic: thread-basics
tags: [thread, lifecycle]
posts: [thread-va-concurrency-co-ban]
related: [process-vs-thread-java, synchronized-how-it-works, interruptedexception-handling]
quiz:
  question: "Gọi `t.run()` thay vì `t.start()` trên một `Thread` vừa tạo. Chuyện gì xảy ra?"
  options:
    - "Code chạy đồng bộ trên thread hiện tại, không có thread mới"
    - "Giống hệt `start()`, chỉ là cách gọi cũ hơn"
    - "Ném `IllegalThreadStateException` vì thread chưa start"
    - "Tạo OS thread mới nhưng bỏ qua trạng thái `NEW`"
  answer: 0
  why: "Chỉ `start()` mới tạo OS thread rồi gọi `run()` trên đó; gọi `run()` trực tiếp chỉ là gọi method bình thường. `IllegalThreadStateException` là khi gọi `start()` hai lần."
---

## Trả lời ngắn

`Thread.State` có **6 trạng thái**: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`, `TERMINATED`. **`start()` mới tạo OS thread mới**; **gọi `run()` trực tiếp chỉ là gọi method** trên thread hiện tại.

```mermaid
flowchart TD
  N["NEW"] -->|"start"| R["RUNNABLE"]
  R -->|"chờ monitor synchronized"| B["BLOCKED"]
  B -->|"lấy được monitor"| R
  R -->|"wait, join, park"| W["WAITING"]
  R -->|"sleep, wait có hạn"| TW["TIMED_WAITING"]
  R -->|"run kết thúc"| T["TERMINATED"]
```

**3 ý phải nói:**

1. **6 trạng thái**, không có "RUNNING" riêng: `RUNNABLE` gồm cả đang chạy, sẵn sàng chạy và chờ I/O socket.
2. **`start()`** tạo OS thread mới rồi gọi `run()` trên đó; gọi **`run()`** trực tiếp chỉ chạy trên thread hiện tại.
3. **`sleep` giữ lock**, **`wait` nhả lock**; nên truyền `Runnable`/`Callable` cho **executor**, đừng `extends Thread`.

## 1. Sáu trạng thái là gì?

| Trạng thái | Khi nào |
|---|---|
| `NEW` | đã `new Thread(...)`, chưa `start()` |
| `RUNNABLE` | đang chạy **hoặc** sẵn sàng chạy; cả khi đang chờ I/O socket |
| `BLOCKED` | chờ lấy monitor của `synchronized` |
| `WAITING` | `wait()`, `join()`, `LockSupport.park()` không timeout |
| `TIMED_WAITING` | `sleep(ms)`, `wait(ms)`, `join(ms)` |
| `TERMINATED` | `run()` kết thúc (bình thường hoặc do exception) |

Java **không tách** "running" và "ready": cả hai là `RUNNABLE`. Gọi `start()` lần hai ném `IllegalThreadStateException`.

## 2. `start()` khác `run()` thế nào?

```java
Thread t = Thread.ofPlatform().name("worker").unstarted(() -> work());
t.run();     // chạy work() trên thread hiện tại, không có thread mới
t.start();   // tạo thread mới, work() chạy trên "worker"
t.join();    // thread gọi chờ t xong
```

## 3. `sleep()` khác `wait()` ra sao?

| Tiêu chí | `sleep` | `wait` |
|---|---|---|
| Thuộc | static của `Thread` | `Object` |
| Cần giữ monitor | Không | Có |
| Nhả lock khi chờ | Không | Có |

## 4. Có mấy cách tạo thread? Nên chọn cách nào?

```java
new MyThread().start();                         // 1. extends Thread: ít dùng
new Thread(() -> work()).start();               // 2. Runnable (lambda)
executor.submit(() -> compute());               // 3. Runnable/Callable qua ExecutorService
Thread.ofVirtual().start(() -> work());         // 4. virtual thread (Java 21+)
```


- **`Callable<V>`**: trả kết quả và ném checked exception; `Runnable` thì không.
- **Tách task khỏi thread**: tái dùng pool, test dễ hơn.
- **`extends Thread`**: gắn chặt logic với cơ chế chạy, và dùng mất suất kế thừa duy nhất.
- **Trong code production**: gần như luôn là cách 3 (pool có giới hạn, đặt tên thread) hoặc cách 4 cho việc chờ I/O.

## Câu hỏi nối tiếp

- **T1, T2, T3 chạy lần lượt thế nào?** `join()` nối tiếp, hoặc một single-thread executor; chờ cả ba thì `invokeAll` hoặc `CountDownLatch`.
- **Daemon thread là gì?** JVM thoát khi mọi user thread kết thúc; daemon bị dừng đột ngột, không chạy `finally`. Dùng cho việc nền, không dùng để ghi dữ liệu.
- **Thread dump nhiều `BLOCKED` trên một lock?** Dấu hiệu tranh chấp lock.
- **`setPriority(10)` có làm thread chạy trước không?** Không đảm bảo: priority chỉ là gợi ý, trên Linux HotSpot mặc định bỏ qua. Virtual thread luôn priority 5.
- **Bẫy:** "Thread đang đọc socket ở trạng thái `WAITING`." Nó là `RUNNABLE` vì đang nằm trong native I/O.
