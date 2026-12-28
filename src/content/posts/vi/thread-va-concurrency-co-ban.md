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

Service có một worker lấy việc từ hàng đợi ra làm: gửi email, xuất hoá đơn. Mỗi lần deploy, Kubernetes báo pod cũ dừng và cho 30 giây. Worker không dừng. Hết 30 giây, process bị giết ngang, 40 việc đang dở bị làm lại ở pod mới, và vài khách nhận cùng một email hai lần.

Người viết có gọi `shutdownNow()`, đúng như tài liệu. Muốn hiểu vì sao nó không có tác dụng thì cần biết thread chạy và dừng thế nào.

## start() tạo thread, run() thì không

Chương trình đang chạy là một process, có vùng nhớ riêng. Trong đó có nhiều thread, mỗi thread là một dòng công việc chạy độc lập. Các thread dùng chung object trên heap, còn biến cục bộ thì mỗi thread giữ trên stack của mình. Mỗi request tới Tomcat được một thread nhận và làm từ đầu tới cuối.

Việc cần làm viết thành `Runnable`, hoặc `Callable` nếu cần trả kết quả. Giao việc cho thread bằng `start()`:

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // "on main": không có thread mới
t.start();  // "on worker-1"; start() lần hai ném IllegalThreadStateException
```

Gọi nhầm `run()` thì code vẫn ra kết quả đúng, chỉ là chạy ngay trên thread hiện tại, người gọi phải đứng chờ. Lỗi này khó thấy vì chẳng có gì báo. In tên thread ra là biết.

Trong code thật bạn hiếm khi tự viết `new Thread`. Mỗi request tạo một thread thì lúc đông khách sẽ có hàng nghìn cái, mỗi cái cần tới 1 MB stack. Hãy đưa việc cho `ExecutorService`, nó giữ sẵn một số thread và dùng lại. Việc chủ yếu là ngồi chờ mạng thì dùng virtual thread, có từ Java 21. [Phần 3](https://steelreed.com/posts/executorservice-va-virtual-thread/) nói kỹ hai thứ này.

## Không ai tắt được thread giùm bạn

Java từng có `Thread.stop()` và đã bỏ, vì cắt ngang một thread đang sửa dữ liệu chung sẽ để lại dữ liệu dở dang. Cách còn lại là nhờ. `interrupt()` bật một cái cờ trên thread kia, nghĩa là "xong thì nghỉ nhé". Thread đó phải tự xem cờ và tự thoát.

Nếu thread đang chờ, ví dụ trong `sleep` hay `queue.take()`, nó được đánh thức bằng `InterruptedException`. Chỗ hay vấp nằm ở đây: ném exception xong thì cờ bị xoá. Bắt nó, ghi một dòng log rồi vòng lại là lời nhắn mất hẳn. `shutdownNow()` chỉ gọi `interrupt()`, nên worker như vậy sẽ chạy mãi.

Vòng lặp viết đúng trông thế này:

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

Hàm của bạn không phải vòng lặp ngoài cùng thì đơn giản hơn: khai `throws InterruptedException` và để người gọi lo.

Có một trường hợp cờ này không giúp được. Thread thường đang chờ đọc từ socket thì không phản ứng với `interrupt()`. Vì vậy mọi lời gọi HTTP và database đều cần timeout, không thì worker có thể kẹt ở đó quá 30 giây.

## 200 thread RUNNABLE mà CPU chỉ 4%

Khi service đứng, bạn chụp thread dump bằng `jstack <pid>` và thấy mỗi thread kèm một trạng thái. Có sáu trạng thái, thường gặp nhất là bốn cái này.

`RUNNABLE` dễ hiểu nhầm nhất. Nó gồm thread đang tính toán, thread đang đợi tới lượt CPU, và cả thread đang chờ dữ liệu từ socket, vì JVM không phân biệt được. Hãy nhìn dòng trên cùng của stack: thấy `NioSocketImpl.read` là đang chờ mạng.

`BLOCKED` là chờ vào một khối `synchronized` có người đang giữ. `WAITING` là chờ không hạn, như `join()`, `queue.take()` hay chờ một `ReentrantLock`. `TIMED_WAITING` cũng vậy nhưng có hạn, như `sleep`. Một pool rảnh việc sẽ có nhiều thread `WAITING`, đó là chuyện bình thường.

Một dump chỉ là một tấm ảnh. Chụp hai, ba cái cách nhau vài giây, thread nào đứng yên một chỗ qua cả ba mới đáng nghi.

## Chờ nhau mà không đoán giờ

Trong test hay thấy `Thread.sleep(500)` để đợi thread kia làm xong. Máy bạn chạy đủ, máy CI chậm hơn thì đỏ, lúc có lúc không. Nói thẳng mình chờ cái gì: `t.join()` chờ thread kết thúc, `CountDownLatch` chờ một mốc, `future.get(2, TimeUnit.SECONDS)` chờ kết quả. Luôn dùng bản có thời hạn, để lúc hỏng thì test đỏ ngay, khỏi treo.

## Bài tập

### Bài 1: Worker nhận lệnh dừng mà vẫn chạy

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
`take()` ném `InterruptedException` và xoá cờ, `catch` ghi log rồi quay lại `while (true)`. Lời nhắn dừng chỉ được gửi một lần và đã mất.

Test: đưa worker vào `Executors.newSingleThreadExecutor()`, gọi `shutdownNow()`, rồi `assertTrue(pool.awaitTermination(2, TimeUnit.SECONDS))`. Với code này test đỏ.

Sửa theo vòng lặp ở trên, test sẽ xanh. Nếu `process(job)` có gọi HTTP thì đặt read timeout ngắn hơn hẳn 30 giây. Và vì process vẫn có thể bị giết giữa chừng, việc gửi email nên kiểm xem mã việc này đã gửi chưa.
::::

### Bài 2: Tăng pool lên 400

p99 từ 200 ms lên 30 s, CPU 4%. Thread dump: cả 200 thread `http-nio-8080-exec-*` đều `RUNNABLE`, dòng trên cùng là `NioSocketImpl.read`, phía dưới là lời gọi tới service thanh toán. Đồng nghiệp nói "200 thread đang đốt CPU, tăng pool lên 400". Bạn trả lời sao, làm gì trong 15 phút đầu, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Đốt CPU thì CPU không thể là 4%. Cả 200 thread đang chờ service thanh toán trả lời. Tăng lên 400 thì có 400 thread cùng chờ, và service đang chậm kia nhận thêm gấp đôi lời gọi.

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
