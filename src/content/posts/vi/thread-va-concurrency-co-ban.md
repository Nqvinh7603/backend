---
title: "Thread trong Java: tạo thread, lifecycle và interrupt"
description: "Mỗi lần deploy lại có vài email gửi hai lần, vì worker được bảo dừng mà không chịu dừng. Bài cho người mới học thread: tạo ra lúc nào, xin nó dừng thế nào, và đọc thread dump khi cả 200 thread đều ghi RUNNABLE mà CPU gần như không chạy."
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
Chỉ `start()` mới tạo thread mới, `run()` chỉ là gọi hàm bình thường. Muốn dừng một thread thì bật cờ interrupt rồi để nó tự dừng, nên code bắt `InterruptedException` xong chạy tiếp sẽ không bao giờ tắt được. Trong thread dump, `RUNNABLE` gồm cả thread đang ngồi chờ mạng.
:::

::::sheet
### Process và thread khác nhau ở bộ nhớ
**Process** là chương trình đang chạy, có bộ nhớ riêng. **Thread** là luồng thực thi bên trong process. Các thread dùng chung heap, mỗi thread có stack riêng.

| | Process | Thread |
| --- | --- | --- |
| Bộ nhớ | Riêng, tách biệt | Chung heap, stack riêng |
| Chi phí tạo | Lớn | ~1 MB stack + OS thread |
| Giao tiếp | IPC: socket, pipe | Chung object trên heap |

### Khi nào nên dùng nhiều thread
**Concurrency** là nhiều việc cùng dở dang, **parallelism** là nhiều việc chạy cùng lúc trên nhiều core. Server 2 core nhận 200 request thì chỉ chạy song song được 2.

- Việc I/O bound (DB, HTTP) chủ yếu là chờ, nên nhiều thread có lợi
- Việc CPU bound dùng quá số core chỉ thêm context switch
- Việc chậm như gửi email nên chuyển sang thread khác

### Tạo thread với Runnable, Callable và start()
Viết việc cần làm thành `Runnable`, hoặc `Callable` nếu cần trả kết quả qua `Future`. Chỉ `start()` mới tạo thread mới.

```java
Thread t = new Thread(task, "worker-1");
t.run();   // chạy trên main, không có thread mới
t.start(); // JVM tạo thread mới, gọi run()
t.join();
t.start(); // IllegalThreadStateException
```

### Sáu trạng thái của thread
Java không có trạng thái RUNNING. Thread đang chạy và thread chờ CPU đều là `RUNNABLE`, còn `BLOCKED` chỉ dành cho thread chờ `synchronized`.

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

### Dừng thread bằng interrupt()
`interrupt()` chỉ bật cờ, thread kia phải tự kiểm tra và tự dừng. Method đang chờ như `sleep` sẽ xoá cờ và ném `InterruptedException`.

- Cách 1 là khai báo `throws InterruptedException`
- Cách 2 là gọi `Thread.currentThread().interrupt()` rồi thoát
- Thread thường đang đọc socket không phản ứng, nên cần timeout
- `sleep` vẫn giữ lock, còn `wait` nhả monitor

### Ghi nhớ
- Các thread dùng chung heap, mỗi thread có stack riêng.
- Thread chờ đọc socket vẫn hiện `RUNNABLE` trong thread dump.
- Thread chờ `ReentrantLock` hiện `WAITING`, không hiện `BLOCKED`.
- Luôn gọi `Future.get()` kèm timeout.
### Điểm phỏng vấn
- `start()` khác `run()` thế nào? → `start()` tạo thread mới, `run()` chỉ là gọi method.
- Thread có mấy trạng thái? → Có sáu, không có RUNNING riêng.
- Xử lý `InterruptedException` thế nào? → Ném tiếp, hoặc bật lại cờ interrupt rồi thoát.
### Lỗi thường gặp
- Bắt `InterruptedException` rồi chỉ log, nên `shutdownNow()` không dừng được task.
- Tin rằng `getState()` ngay sau `start()` luôn là `RUNNABLE`.
- Dùng `Thread.sleep` để chờ thread khác thay vì `join()` hay `CountDownLatch`.
::::

Mỗi lần deploy, Kubernetes báo pod cũ dừng và cho 30 giây. Worker gửi email trong pod không dừng, dù code có gọi `shutdownNow()`. Hết 30 giây, process bị buộc dừng, 40 việc đang dở bị làm lại ở pod mới, và vài khách nhận cùng một email hai lần.

## Tạo thread mới bằng start()

**Chỉ `start()` mới tạo thread mới. Gọi nhầm `run()` thì việc chạy ngay trên thread hiện tại mà không báo lỗi.**

Các thread trong một process dùng chung object trên heap, còn biến cục bộ thì mỗi thread giữ trên stack của mình. Việc cần làm viết thành `Runnable`, hoặc `Callable` nếu cần trả kết quả.

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // "on main": không có thread mới
t.start();  // "on worker-1"; start() lần hai ném IllegalThreadStateException
```

Trong code thật bạn hiếm khi tự viết `new Thread`, vì mỗi thread cần tới 1 MB stack:

- Dùng `ExecutorService`, nó giữ sẵn một số thread và dùng lại.
- Việc chủ yếu là chờ mạng thì dùng virtual thread, có từ Java 21.

[Phần 3](https://steelreed.com/posts/executorservice-va-virtual-thread/) nói kỹ hai thứ này.

## Dừng thread bằng interrupt()

**`interrupt()` chỉ bật cờ yêu cầu dừng. Thread kia phải tự kiểm tra cờ và tự thoát.**

```java
public void run() {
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
```

1. Thread đang chờ, như trong `sleep` hay `queue.take()`, được đánh thức bằng `InterruptedException`.
2. Lúc đó cờ đã bị xoá. Chỉ ghi log rồi lặp tiếp thì yêu cầu dừng bị mất, và đây là lý do worker ở trên chạy mãi.
3. Hãy bật lại cờ rồi thoát. Hàm không phải vòng lặp ngoài cùng thì khai `throws InterruptedException` cho người gọi xử lý.

Thread thường đang đọc socket không phản ứng với `interrupt()`, nên mọi lời gọi HTTP và database đều cần timeout. Java đã bỏ `Thread.stop()`, vì cắt ngang một thread đang sửa dữ liệu chung sẽ để lại dữ liệu dở dang.

## Đọc trạng thái thread trong thread dump

**`RUNNABLE` chưa chắc là đang chạy. Thread chờ dữ liệu từ socket cũng hiện như vậy.**

Service bị treo thì chụp thread dump bằng `jstack <pid>`. Bốn trạng thái thường gặp trong sáu:

| Trạng thái | Nghĩa |
| --- | --- |
| `RUNNABLE` | Đang tính, đợi CPU, hoặc chờ socket. Dòng trên cùng là `NioSocketImpl.read` thì đang chờ mạng |
| `BLOCKED` | Chờ vào khối `synchronized` có người đang giữ |
| `WAITING` | Chờ không hạn: `join()`, `queue.take()`, `ReentrantLock`. Pool rảnh việc có nhiều thread này là bình thường |
| `TIMED_WAITING` | Chờ có hạn, như `sleep` |

Hãy chụp hai, ba cái cách nhau vài giây. Thread nào dừng ở cùng một dòng code trong mọi dump mới đáng nghi.

## Chờ thread khác bằng join() và CountDownLatch

**Viết rõ mình đang chờ điều gì, kèm thời hạn, thay cho `Thread.sleep(500)`.**

| Chờ | Dùng |
| --- | --- |
| Thread kết thúc | `t.join()` |
| Một mốc | `CountDownLatch` |
| Kết quả | `future.get(2, TimeUnit.SECONDS)` |

500 ms đủ trên máy bạn, nhưng trên máy CI chậm hơn thì test lúc xanh lúc đỏ. Có thời hạn thì khi code hỏng, test báo lỗi thay vì treo.

## Bài tập

### Bài 1: Sửa worker không dừng khi gọi shutdownNow()

Đây là worker trong chuyện đầu bài. Người viết ghi "dừng sạch khi gọi `shutdownNow()`". Viết một test chứng minh điều ngược lại, rồi sửa.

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

::::deep[Lời giải Bài 1]
`take()` ném `InterruptedException` và xoá cờ, `catch` ghi log rồi quay lại `while (true)`. Yêu cầu dừng chỉ được gửi một lần và đã mất.

Test: đưa worker vào `Executors.newSingleThreadExecutor()`, gọi `shutdownNow()`, rồi `assertTrue(pool.awaitTermination(2, TimeUnit.SECONDS))`. Với code này test đỏ.

Sửa theo vòng lặp ở trên, test sẽ xanh. Nếu `process(job)` có gọi HTTP thì đặt read timeout ngắn hơn hẳn 30 giây. Và vì process vẫn có thể bị buộc dừng giữa chừng, việc gửi email nên kiểm xem mã việc này đã gửi chưa.
::::

### Bài 2: Xử lý 200 thread RUNNABLE chờ service thanh toán

p99 từ 200 ms lên 30 s, CPU 4%. Thread dump: cả 200 thread `http-nio-8080-exec-*` đều `RUNNABLE`, dòng trên cùng là `NioSocketImpl.read`, phía dưới là lời gọi tới service thanh toán. Đồng nghiệp nói "200 thread đang đốt CPU, tăng pool lên 400". Bạn trả lời sao, làm gì trong 15 phút đầu, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Nếu 200 thread đang tính toán thì CPU không thể chỉ 4%. Cả 200 thread đang chờ service thanh toán trả lời. Tăng lên 400 thì có 400 thread cùng chờ, và service đang chậm kia nhận thêm gấp đôi lời gọi.

Trong 15 phút đầu, chụp thêm hai dump để chắc chúng đứng yên, mở dashboard của service thanh toán, rồi cho luồng thanh toán trả lỗi nhanh (bật circuit breaker nếu có) để các API khác còn thread mà chạy.

Sửa gốc: đặt connect timeout và read timeout cho HTTP client. Giới hạn số lời gọi cùng lúc tới thanh toán, ví dụ 50, để lần sau nó chậm thì 150 thread còn lại vẫn phục vụ được.
::::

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
