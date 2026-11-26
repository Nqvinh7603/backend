---
title: "Thread trong Java có những trạng thái nào? start() khác run() thế nào?"
level: junior
access: free
order: 20
tags: [thread, lifecycle]
posts: [thread-va-concurrency-co-ban]
related: [process-vs-thread-java, synchronized-how-it-works, interruptedexception-handling]
---

## Trả lời ngắn

`Thread.State` có 6 trạng thái: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`, `TERMINATED`. `start()` mới tạo OS thread mới và gọi `run()` trên thread đó; gọi `run()` trực tiếp chỉ là gọi method bình thường trên thread hiện tại. Nên truyền `Runnable`/`Callable` cho executor thay vì `extends Thread`.

## Giải thích sâu

- `NEW`: đã `new Thread(...)` nhưng chưa `start()`. Gọi `start()` lần hai ném `IllegalThreadStateException`.
- `RUNNABLE`: đang chạy hoặc sẵn sàng chạy; Java không tách "running" và "ready". Thread đang chờ I/O socket cũng hiện `RUNNABLE`.
- `BLOCKED`: chờ lấy monitor của `synchronized`.
- `WAITING`: `wait()`, `join()`, `LockSupport.park()` không timeout.
- `TIMED_WAITING`: `sleep(ms)`, `wait(ms)`, `join(ms)`.
- `TERMINATED`: `run()` kết thúc (bình thường hoặc do exception).

**`sleep()` vs `wait()`**: `sleep` là static của `Thread`, không nhả lock; `wait` là của `Object`, phải gọi khi đang giữ monitor và nhả monitor trong lúc chờ.

**`Runnable` vs `Callable`**: `Callable<V>` trả kết quả và ném checked exception. Tách task khỏi thread giúp tái sử dụng pool và test dễ hơn; `extends Thread` gắn chặt logic với cơ chế chạy.

**Daemon thread**: JVM thoát khi mọi user thread (non-daemon) đã kết thúc; daemon thread bị dừng đột ngột, không chạy `finally`. Dùng cho việc nền như GC, không dùng cho việc ghi dữ liệu.

```java
Thread t = Thread.ofPlatform().name("worker").start(() -> work());
t.join(); // main chờ t xong
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Làm sao T1, T2, T3 chạy lần lượt?" → `join()` nối tiếp, hoặc đơn giản là một single-thread executor; chờ cả ba thì `invokeAll` hoặc `CountDownLatch`.
- Khi đọc thread dump, nhiều thread `BLOCKED` trên cùng một lock là dấu hiệu tranh chấp lock.
- **Hiểu lầm thường gặp:** thread đang đọc socket có trạng thái `WAITING`. Thực tế nó là `RUNNABLE` vì đang nằm trong native I/O.
