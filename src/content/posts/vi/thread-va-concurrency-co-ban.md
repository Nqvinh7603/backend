---
title: "Thread trong Java: tạo thread, lifecycle và interrupt"
description: "Thread là gì và khác process thế nào, concurrency và parallelism, Thread/Runnable/Callable, start và run, 6 trạng thái khi đọc thread dump, dừng thread bằng interrupt; cách duyệt code đa luồng do AI viết."
date: 2026-11-17
area: concurrency
level: junior
access: pro
kind: concept
series: backend-fundamentals
tags: [thread-lifecycle, runnable, callable, start-vs-run, interrupt]
---

> Cụm bài **Thread và concurrency trong Java**: **1. Tạo thread và lifecycle** · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread) · [4. CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
```mermaid
flowchart LR
  T["Task: Runnable, Callable"] --> E["Executor chọn thread"]
  E --> S["start: NEW sang RUNNABLE"]
  S --> W["Chờ: BLOCKED, WAITING"]
  W --> X["interrupt: task tự dừng"]
```

- **Thread** là luồng thực thi trong process: chung heap, stack riêng; OS lập lịch từng thread lên CPU.
- Viết task là `Runnable`/`Callable`, để executor chọn thread; chỉ `start()` tạo thread mới, và chỉ gọi được một lần.
- 6 trạng thái, không có RUNNING; thread chờ socket vẫn báo `RUNNABLE`.
- Không có cách an toàn để giết thread: `interrupt()` chỉ bật cờ, task phải tự kiểm tra và tự dừng.
- Bắt `InterruptedException` rồi chỉ log là **nuốt yêu cầu dừng**: ném tiếp hoặc bật lại cờ.

**Đọc tiếp nếu:** bạn đọc thread dump mà chưa chắc `RUNNABLE` nghĩa là gì, hoặc service tắt chậm khi deploy.
:::

::::sheet
### Process và thread
**Process** là chương trình đang chạy với bộ nhớ riêng. **Thread** là luồng thực thi bên trong process: chung heap, mỗi thread có stack riêng.

| | Process | Thread |
| --- | --- | --- |
| Bộ nhớ | Riêng, tách biệt | Chung heap, stack riêng |
| Chi phí tạo | Lớn | ~1 MB stack + OS thread |
| Giao tiếp | IPC: socket, pipe | Chung object trên heap |

### Concurrency và khi nào thread giúp
**Concurrency**: nhiều việc dở dang cùng lúc (cấu trúc). **Parallelism**: chạy thật cùng lúc trên nhiều core. Server 2 core, 200 request: parallelism tối đa là 2.

- I/O bound (DB, HTTP): thread ngồi chờ, nhiều thread có lợi
- CPU bound: quá số core chỉ thêm context switch
- Giữ phản hồi: tách việc chậm như gửi email

### Runnable, Callable và start
Viết task là `Runnable` (không kết quả) hoặc `Callable` (trả kết quả qua **Future**), để executor chọn thread. Chỉ **start()** mới tạo thread mới.

```java
Thread t = new Thread(task, "worker-1");
t.run();   // chạy trên main, không có thread mới
t.start(); // JVM tạo thread mới, gọi run()
t.join();
t.start(); // IllegalThreadStateException
```

### Sáu trạng thái của thread
`getState()` trả một trong 6 giá trị. Không có RUNNING: đang chạy hay chờ CPU đều là **RUNNABLE**; **BLOCKED** chỉ dành cho `synchronized`.

```mermaid
flowchart TD
  N["NEW"] -->|start| R["RUNNABLE"]
  R -->|"synchronized bị giữ"| B["BLOCKED"]
  R -->|"wait, join, park"| W["WAITING"]
  R -->|"sleep, join(ms)"| T["TIMED_WAITING"]
  B --> R
  W --> R
  T --> R
  R -->|"run xong"| X["TERMINATED"]
```

### Dừng thread bằng interrupt
Không có cách an toàn để giết thread. `interrupt()` chỉ bật **cờ**; thread kia tự kiểm tra và tự dừng. Method chặn ném **InterruptedException** và xoá cờ.

- Cách 1: khai báo `throws InterruptedException`
- Cách 2: gọi `Thread.currentThread().interrupt()` rồi thoát
- I/O socket cổ điển không phản ứng: đóng socket, đặt timeout
- `sleep` giữ lock, `wait` nhả monitor

### Ghi nhớ
- Thread chung heap, mỗi thread có stack riêng.
- Thread chờ I/O vẫn báo `RUNNABLE` trong thread dump.
- Thread chờ `ReentrantLock` hiện `WAITING`, không phải `BLOCKED`.
- `Future.get()` ở production luôn dùng bản có timeout.
### Điểm phỏng vấn
- `start()` khác `run()`? → `start` tạo thread mới; `run` chỉ gọi method.
- Thread có mấy trạng thái? → Sáu, không có RUNNING riêng.
- Xử lý `InterruptedException` thế nào? → Ném tiếp hoặc bật lại cờ interrupt.
### Lỗi thường gặp
- Bắt `InterruptedException` rồi chỉ log: `shutdownNow()` không dừng được task.
- Tin `getState()` ngay sau `start()` chắc chắn là `RUNNABLE`.
- Dùng `Thread.sleep` để đồng bộ thay vì `CountDownLatch`, `join()`.
::::

## 1. Vấn đề

Rolling deploy cho pod 30 giây để tắt. Worker bắt `InterruptedException`, ghi log rồi chạy tiếp, nên `shutdownNow()` không dừng được nó. Hết 30 giây, Kubernetes giết process: **40 job** làm dở bị chạy lại, vài email gửi hai lần.

## 2. Ý chính

Process là một bếp, thread là các đầu bếp dùng chung kho (heap), mỗi người một thớt (stack). Không ai giật dao khỏi tay đầu bếp: chỉ có lời nhắc "nghỉ tay", mỗi người tự chọn lúc dừng. Giật giữa chừng thì dữ liệu chung dở dang; vì vậy `Thread.stop()` bị bỏ hẳn.

| Trạng thái | Nghĩa |
| --- | --- |
| `NEW` | đã tạo object, chưa `start()` |
| `RUNNABLE` | đang chạy **hoặc** sẵn sàng; cả khi đang chặn trên socket |
| `BLOCKED` | chờ vào `synchronized` đang bị giữ |
| `WAITING` / `TIMED_WAITING` | `join()`, `wait()`, `LockSupport.park` (cả `ReentrantLock`), `sleep` |
| `TERMINATED` | `run()` đã xong |

### 2.1 Chọn cách chạy và cách chờ

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `new Thread(...)` | demo, một thread nền sống suốt app | mỗi request một thread |
| `ExecutorService`, pool của framework | hầu hết code backend | chưa nghĩ tới lúc shutdown |
| Virtual thread | nhiều việc chờ I/O | việc tính toán nặng |
| `Thread.sleep` để "chờ cho chắc" | demo | test và code thật: `join()`, `CountDownLatch`, `Future.get(timeout)` |
| `interrupt()` | task tôn trọng cờ interrupt | task chặn trên socket cổ điển: đặt timeout, đóng socket |

### 2.2 Bẫy hay gặp

- `run()` chạy **trên thread hiện tại**: kết quả đúng, chỉ mất song song. Dấu hiệu: tên thread in ra `main`.
- `getState()` ngay sau `start()` không chắc là `RUNNABLE`: thread mới có thể đã tới `sleep()` hoặc đã xong.
- `sleep` không nhả lock đang giữ; `wait()` thì nhả.
- `Future.get()` không timeout là treo vô hạn khi task treo.

## 3. Trong Java

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // "on main": không có thread mới
t.start();  // "on worker-1"; start() lần hai ném IllegalThreadStateException

public void run() {                                  // vòng lặp worker đúng
    while (!Thread.currentThread().isInterrupted()) {
        try {
            String job = queue.poll(1, TimeUnit.SECONDS);
            if (job != null) process(job);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();      // poll đã xoá cờ: bật lại
            return;                                  // rồi dừng thật
        }
    }
}
// shutdownNow() -> awaitTermination(2s) trả true
```

Ngôn ngữ khác: Go không dừng được goroutine từ ngoài, truyền `context.Context` rồi kiểm `ctx.Done()`; C# dùng `CancellationToken`; Node.js dùng `AbortController`.

::::deep[Process, thread, concurrency, parallelism]
| | Process | Thread |
| --- | --- | --- |
| Bộ nhớ | riêng | chung heap, stack riêng |
| Chi phí tạo | lớn | nhỏ hơn, vẫn ~1 MB stack + một OS thread |
| Giao tiếp | IPC: socket, pipe, file | đọc/ghi chung object trên heap |

**Concurrency** là nhiều việc tiến triển xen kẽ; **parallelism** là nhiều việc chạy cùng lúc trên nhiều core. Việc chờ I/O thì thêm thread giúp; việc tính toán thì thêm quá số core là vô ích. Trong một JVM, mỗi request HTTP do một thread của Tomcat xử lý.
::::

## 4. Làm việc với AI

**Giao cho AI:** test shutdown cho worker, tóm tắt thread dump 500 thread thành nhóm theo trạng thái và stack.

**Tự kiểm trong code AI viết:**

- [ ] Không có `new Thread(...)` trong đường xử lý request.
- [ ] Mọi `catch (InterruptedException e)` hoặc ném tiếp, hoặc gọi `Thread.currentThread().interrupt()`.
- [ ] Không gọi `run()` ở chỗ định chạy song song.
- [ ] Test không dùng `Thread.sleep` để chờ.
- [ ] `Future.get()` có timeout; I/O chặn có read timeout; thread có tên.

## 5. Bài tập

### Bài 1: Worker "tắt sạch"

AI viết worker, mô tả "dừng sạch khi gọi `shutdownNow()`". Pod vẫn luôn bị giết sau 30 giây.

```java
public void run() {
    while (true) {
        try {
            String job = queue.take();
            process(job);
        } catch (InterruptedException e) {
            log.warn("interrupted, continue");
        }
    }
}
```

Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
- **Lỗi**: `take()` ném `InterruptedException` **và xoá cờ**; `catch` chỉ log rồi quay lại `while (true)`. Vòng lặp không bao giờ kiểm cờ.
- **Test**: nộp worker vào `newSingleThreadExecutor()`, gọi `shutdownNow()`, `assertTrue(pool.awaitTermination(2, SECONDS))`: đỏ với code hiện tại.
- **Sửa**: vòng lặp như mục 3. Nếu `process(job)` gọi HTTP, đặt read timeout vì interrupt không cắt được socket cổ điển.
::::

### Bài 2: Đọc thread dump

p99 từ 200 ms lên 30 s, CPU 4%. Thread dump: 200/200 thread `http-nio-8080-exec-*` đều `RUNNABLE`, đỉnh stack là `NioSocketImpl.read` dưới lời gọi tới service thanh toán. Đồng nghiệp: "200 thread đang đốt CPU, tăng pool lên 400". Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- `RUNNABLE` gồm cả thread chặn trên I/O; CPU 4% nghĩa là không ai đốt CPU. Cả 200 thread đang chờ service thanh toán.
- Tăng pool chỉ thêm 200 thread cùng chờ, và dồn thêm tải lên service đang chậm.
- **15 phút**: chụp 2–3 dump cách nhau vài giây để chắc không tiến triển, xem dashboard service thanh toán, bật circuit breaker hoặc trả lỗi nhanh cho luồng thanh toán.
- **Sửa gốc**: connect và read timeout cho HTTP client, giới hạn số lời gọi đồng thời (bulkhead).
::::

## Tóm tắt

- Viết task là `Runnable`/`Callable`; chỉ `start()` tạo thread mới.
- 6 trạng thái, không có RUNNING; chờ I/O vẫn là `RUNNABLE`.
- Dừng thread bằng hợp tác: `interrupt()` bật cờ, task tự dừng.
- Bắt `InterruptedException`: ném tiếp hoặc bật lại cờ.
- Đồng bộ bằng `join`, latch, `Future.get(timeout)`, không bằng `sleep`.

Đọc thêm: [Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| thread | /θrɛd/ | luồng thực thi | "Each incoming request is handled by a thread from Tomcat's pool." |
| concurrency | /kənˈkʌrənsi/ | tính đồng thời | "Concurrency is about structure; parallelism is about execution." |
| parallelism | /ˈpærəlɛlɪzəm/ | tính song song | "On a two-core machine, parallelism is capped at two." |
| interrupt | /ˌɪntəˈrʌpt/ | ngắt, yêu cầu dừng | "Interruption is cooperative; the task has to check the flag." |
| context switch | /ˈkɒntɛkst swɪtʃ/ | chuyển ngữ cảnh giữa các thread | "Adding more threads than cores to CPU-bound work only adds context switches." |
| I/O-bound / CPU-bound | /ˌaɪˈoʊ baʊnd/ | bị giới hạn bởi I/O / bởi CPU | "Our workload is I/O-bound, so threads spend most of their time waiting on the database." |
| lifecycle | /ˈlaɪfˌsaɪkəl/ | vòng đời | "A thread's lifecycle goes from NEW through RUNNABLE to TERMINATED." |
| blocking call | /ˈblɒkɪŋ kɔːl/ | lời gọi chặn | "`Future.get()` is a blocking call, so I always pass a timeout." |
