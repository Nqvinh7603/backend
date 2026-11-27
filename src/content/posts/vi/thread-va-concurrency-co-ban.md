---
title: "Thread trong Java: tạo thread, vòng đời và interrupt"
description: "Thread là gì và khác process thế nào, concurrency và parallelism, Thread/Runnable/Callable, start và run, 6 trạng thái khi đọc thread dump, dừng thread bằng interrupt; cách duyệt code đa luồng do AI viết."
date: 2026-11-17
area: concurrency
level: junior
kind: concept
series: backend-fundamentals
tags: [thread-lifecycle, runnable, callable, start-vs-run, interrupt]
---

> Cụm bài **Thread và concurrency trong Java**: **1. Tạo thread và vòng đời** · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread) · [4. CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
```mermaid
flowchart LR
  T["Task: Runnable, Callable"] --> E["Executor chọn thread"]
  E --> S["start: NEW sang RUNNABLE"]
  S --> W["Chờ: BLOCKED, WAITING"]
  S --> I["interrupt: xin dừng, task tự dừng"]
```

- Thread là luồng thực thi trong process: chung heap, stack riêng; OS lập lịch từng thread lên CPU.
- Viết task là `Runnable`/`Callable`, để executor chọn thread; chỉ `start()` tạo thread mới, và chỉ gọi được một lần.
- 6 trạng thái, không có RUNNING; thread chờ socket vẫn báo `RUNNABLE`, chờ `ReentrantLock` báo `WAITING`.
- Không có cách an toàn để giết thread: `interrupt()` chỉ bật cờ, task phải tự kiểm tra và tự dừng.
- Bắt `InterruptedException` rồi chỉ log là nuốt yêu cầu dừng: ném tiếp hoặc bật lại cờ.

**Đọc tiếp nếu:** bạn đọc thread dump mà chưa chắc `RUNNABLE` nghĩa là gì, hoặc service của bạn tắt chậm khi deploy.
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

## 1. Vấn đề thật

Rolling deploy cho pod 30 giây để tắt. Worker đọc queue bắt `InterruptedException`, ghi log rồi chạy tiếp, nên `shutdownNow()` không dừng được nó. Hết 30 giây, Kubernetes giết process: 40 job đang làm dở bị chạy lại, vài email gửi hai lần.

## 2. Vì sao xảy ra

**Ý chính:** thread là tài nguyên của OS, bên ngoài không thể dừng nó an toàn giữa chừng; mọi ngôn ngữ đều dừng bằng hợp tác.

Hình dung process là một bếp, thread là các đầu bếp dùng chung kho (heap), mỗi người một thớt (stack). Không ai giật dao khỏi tay đầu bếp; chỉ có lời nhắc "nghỉ tay", và mỗi người tự chọn lúc dừng. Giật giữa chừng thì món ăn (dữ liệu chung) dở dang: đó là lý do `Thread.stop()` bị bỏ.

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> RUNNABLE: start
  RUNNABLE --> BLOCKED: vào synchronized đang bị giữ
  BLOCKED --> RUNNABLE: lấy được monitor
  RUNNABLE --> WAITING: wait / join / park
  WAITING --> RUNNABLE: notify / thread kia kết thúc / unpark
  RUNNABLE --> TIMED_WAITING: sleep / wait có timeout / join có timeout
  TIMED_WAITING --> RUNNABLE: hết giờ / được đánh thức
  RUNNABLE --> TERMINATED: run kết thúc
  TERMINATED --> [*]
```

| Câu hỏi | Câu trả lời, ngôn ngữ nào cũng vậy |
| --- | --- |
| Thread khác process ở đâu | Process có bộ nhớ riêng; thread chung bộ nhớ nên rẻ hơn nhưng dễ giẫm lên nhau |
| Thêm thread có nhanh hơn | Việc chờ I/O thì có; việc tính toán thì không quá số core |
| Dừng một việc đang chạy | Gửi tín hiệu huỷ, việc đó tự kiểm tra: Go có `context`, C# có `CancellationToken`, Node.js có `AbortController` |
| Việc đang chặn trên socket | Tín hiệu huỷ thường không tới được; cần timeout hoặc đóng kết nối |

## 3. Mô hình tư duy

**Ý chính:** tách việc (task) khỏi người làm (thread); thread do pool hoặc framework quản lý, còn mỗi task phải trả lời được "khi được yêu cầu dừng, tôi dừng ở đâu".

Trước khi viết code đa luồng, hỏi ba câu: việc này chờ I/O hay tính toán, ai sở hữu thread, và task kiểm tra tín hiệu dừng ở chỗ nào.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `new Thread(...)` trực tiếp | demo, một thread nền sống suốt app | mỗi request một thread, hay cần giới hạn số lượng |
| `ExecutorService`, pool của framework | hầu hết code backend | chưa nghĩ tới lúc shutdown |
| Virtual thread ([phần 3](/posts/executorservice-va-virtual-thread)) | nhiều việc chờ I/O | việc tính toán nặng |
| `Thread.sleep` để "chờ cho chắc" | demo | test và code thật: dùng `join()`, `CountDownLatch`, `Future.get(timeout)` |
| `interrupt()` | dừng task tôn trọng cờ interrupt | task chặn trên socket cổ điển: đặt timeout, đóng socket |

## 4. Trong Java

**Ý chính:** task là `Runnable` hoặc `Callable`; `start()` tạo thread; vòng lặp worker kiểm tra cờ interrupt và bật lại cờ khi bắt `InterruptedException`.

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // chạy trên main, không có thread mới
t.start();  // JVM tạo thread mới, gọi run(); start() lần hai ném IllegalThreadStateException

void pollQueue(BlockingQueue<String> queue) {
    while (!Thread.currentThread().isInterrupted()) {
        try {
            String job = queue.poll(1, TimeUnit.SECONDS);
            if (job != null) process(job);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // poll đã xoá cờ: bật lại để vòng lặp thoát
        }
    }
}
```

Ngôn ngữ khác: Go không dừng được goroutine từ ngoài, truyền `context.Context` rồi kiểm tra `ctx.Done()`; C# dùng `CancellationToken`; Node.js một luồng, huỷ bằng `AbortController`. Demo dưới đây chạy trên JDK 21; `Thread.stop()` không còn trong JDK 26 trở đi.

::::deep[Process, thread, concurrency và parallelism]
Thread là luồng thực thi bên trong process, chung heap, có stack và program counter riêng, và là đơn vị OS lập lịch lên CPU.

| | Process | Thread |
| --- | --- | --- |
| Bộ nhớ | Riêng, tách biệt | Chung heap, stack riêng |
| Chi phí tạo | Lớn (fork, bảng trang mới) | Nhỏ hơn nhiều, nhưng vẫn ~1 MB stack + một OS thread |
| Giao tiếp | IPC: socket, pipe, file | Đọc/ghi chung object trên heap |
| Một cái chết | Process khác không sao | Exception chưa bắt chỉ giết thread đó, nhưng dữ liệu chung bị hỏng thì cả process chịu |

**Concurrency** là chuyện **cấu trúc** (nhiều việc dở dang, có thể xen kẽ trên một core); **parallelism** là chuyện **thực thi** (chạy thật cùng lúc trên nhiều core). Server 2 core phục vụ 200 request: concurrency cao, parallelism tối đa là 2.

| Loại việc | Thread có giúp? |
| --- | --- |
| I/O bound (DB, HTTP, file) | Có: thread chủ yếu ngồi chờ; phổ biến nhất ở backend |
| CPU bound (nén ảnh, mã hoá) | Không quá số core, chỉ tốn context switch |
| Giữ phản hồi | Tách việc chậm khỏi thread phải luôn rảnh (request thread, event loop Netty) |

Cái giá: race condition, deadlock, lỗi khó tái hiện vì phụ thuộc thời điểm ([phần 2](/posts/race-condition-volatile-deadlock)).

Tomcat, HikariCP, `@Scheduled`, Kafka consumer đều chạy trên **thread**; khi số đếm lệch, app treo hay người A thấy dữ liệu của người B, người hiểu thread mới tìm ra nguyên nhân. Cần biết Java cơ bản và [exception](/posts/exception-trong-java); [phần 2](/posts/race-condition-volatile-deadlock) nói về race condition, `volatile`, deadlock, [phần 3](/posts/executorservice-va-virtual-thread) về thread pool, virtual thread, `ThreadLocal` (demo chạy trên JDK 21).
::::

::::deep[Thêm ví dụ thread và các thread có sẵn trong JVM]
- Ví dụ thread trong trình duyệt: trong **một** trình duyệt, một thread vẽ giao diện, một thread tải ảnh, một thread chạy JavaScript.
- Giữ phản hồi ngoài backend: thread giao diện của app desktop/Android phải luôn rảnh, nên việc chậm chạy ở thread khác.
- Mỗi chương trình Java khởi động với ít nhất thread `main` chạy method `main`, kèm vài thread nền của JVM (GC, JIT compiler, Finalizer, Signal Dispatcher).
- Cách OS quản lý process, thread và context switch (chuyển CPU từ thread này sang thread khác): [Hệ điều hành cho backend: kernel, system call, process và thread](/posts/he-dieu-hanh-kernel-process-thread).
- Ví dụ "vừa nghe nhạc, vừa lướt web, vừa tải file" thật ra là ba **process**. Ví dụ đúng cho thread: trong **một** JVM, mỗi request HTTP do một thread của Tomcat xử lý.
- I/O bound: nhiều thread giữ CPU không rảnh. Gửi email, xuất báo cáo là việc chậm điển hình. Race condition là dữ liệu chung bị tranh chấp, deadlock là chờ nhau mãi.
::::

::::deep[Tạo thread: `extends Thread` và `implements Runnable`]
Tách "việc cần làm" (`Runnable`, hoặc `Callable` nếu cần kết quả) khỏi "người làm" (`Thread` hay executor); chỉ `start()` mới tạo thread mới.

**`extends Thread` và `implements Runnable`**

```java
// Cách 1: kế thừa Thread
class ReportThread extends Thread {
    @Override
    public void run() {
        System.out.println("building report on " + getName());
    }
}

// Cách 2: tách "việc cần làm" (Runnable) khỏi "người làm" (Thread)
Runnable sendEmail = () -> System.out.println("sending on " + Thread.currentThread().getName());

new ReportThread().start();
new Thread(sendEmail, "mailer").start();
```

`Runnable` là functional interface chỉ có `void run()`, nên viết bằng lambda được.

**Hai thread chạy xen kẽ**

`main` in dòng của nó trước cả hai thread vì `start()` trả về ngay. Thứ tự giữa hai thread do OS quyết định; muốn chờ thì dùng `join()` (mục 4).
::::

::::deep[Demo hai thread đếm ngược xen kẽ và output]
Hai việc đếm ngược trên hai thread, mỗi vòng nghỉ bằng `Thread.sleep` để thấy chúng xen kẽ:

```java
public class Interleave {
    static class Countdown implements Runnable {
        private final String label;
        private final long pauseMs;

        Countdown(String label, long pauseMs) {
            this.label = label;
            this.pauseMs = pauseMs;
        }

        @Override
        public void run() {
            for (int i = 3; i >= 1; i--) {
                System.out.println(label + " " + i + " on " + Thread.currentThread().getName());
                try {
                    Thread.sleep(pauseMs);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread download = new Thread(new Countdown("download", 100), "t-download");
        Thread resize = new Thread(new Countdown("resize", 150), "t-resize");
        download.start();
        resize.start();
        System.out.println("main keeps going on " + Thread.currentThread().getName());
        download.join();
        resize.join();
        System.out.println("both done");
    }
}
```

Một lần chạy:

```text
main keeps going on main
resize 3 on t-resize
download 3 on t-download
download 2 on t-download
resize 2 on t-resize
download 1 on t-download
resize 1 on t-resize
both done
```

Các bước: class `implements Runnable`, override `run()`, truyền object vào constructor của `Thread`, gọi `start()`. `start()` không chờ `run()` xong. Trong output, `resize 3` in trước `download 3` dù `download` start trước: đừng dựa vào thứ tự.
::::

::::deep[`Callable` và `Future`: khi cần kết quả]
`Callable<V>.call()` trả `V` và được `throws Exception`; đưa cho `ExecutorService` ([phần 3](/posts/executorservice-va-virtual-thread)) để nhận `Future<V>`:

```java
import java.util.concurrent.*;

public class CallableDemo {
    public static void main(String[] args) throws InterruptedException {
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> priceLookup = () -> {
                Thread.sleep(200);              // giả lập gọi API
                return 42_000;
            };
            Future<Integer> price = pool.submit(priceLookup);
            Future<Integer> broken = pool.submit(() -> {
                throw new IllegalStateException("upstream down");
            });

            try {
                System.out.println("price = " + price.get(1, TimeUnit.SECONDS));
                broken.get();
            } catch (ExecutionException e) {
                System.out.println("task failed: " + e.getCause());
            } catch (TimeoutException e) {
                price.cancel(true);
                System.out.println("too slow, cancelled");
            }
        }
    }
}
// price = 42000
// task failed: java.lang.IllegalStateException: upstream down
```

- `get()` chặn tới khi có kết quả; production luôn dùng bản có timeout.
- Lỗi trong task gói vào `ExecutionException`, lỗi gốc ở `getCause()`.
- `cancel(true)` interrupt thread chạy task (chỉ dừng nếu task tôn trọng interrupt).

:::tradeoff[`extends Thread` vs `Runnable` vs `Callable`]{level=junior}
| | Đặc điểm | Dùng khi |
| --- | --- | --- |
| `extends Thread` | Gộp việc với cơ chế chạy, mất quyền kế thừa, không hợp thread pool | Gần như không dùng |
| `Runnable` | Không kết quả, không checked exception | Fire-and-forget: `new Thread(r)`, `executor.execute(r)`, virtual thread |
| `Callable<V>` | Trả kết quả, được ném checked exception | `ExecutorService.submit` để lấy `Future<V>` |

Code production hiếm khi gọi `new Thread()` trực tiếp.
:::
::::

::::deep[`start()` và `run()`: demo và bẫy]
```java
public class StartVsRun {
    public static void main(String[] args) throws InterruptedException {
        Runnable task = () -> System.out.println("running in: " + Thread.currentThread().getName());

        Thread t = new Thread(task, "worker-1");
        t.run();    // chỉ là một lời gọi method bình thường
        t.start();  // JVM tạo thread mới, thread đó gọi run()
        t.join();

        try {
            t.start(); // lần thứ hai
        } catch (IllegalThreadStateException e) {
            System.out.println("start twice -> " + e.getClass().getSimpleName());
        }
    }
}
// running in: main
// running in: worker-1
// start twice -> IllegalThreadStateException
```

:::pitfall[Gọi `run()` thay vì `start()` không tạo thread mới]{level=junior}
`thread.run()` chạy **trên thread hiện tại**, tuần tự: kết quả vẫn đúng, chỉ mất song song; dấu hiệu là `Thread.currentThread().getName()` in ra `main`. `start()` lần hai ném `IllegalThreadStateException`, kể cả khi thread đã xong.
:::
::::

::::deep[Thêm về Runnable, Callable và start]
- `Runnable.run()` không trả giá trị, không ném checked exception. Callable không truyền thẳng vào `new Thread(...)` được.
- Ghép nhiều bước bất đồng bộ thì dùng `CompletableFuture`; `Future` thuần chỉ có `get()` chặn. Cách nối bước, gộp kết quả, xử lý lỗi và timeout ở [phần 4](/posts/completablefuture-va-lap-trinh-bat-dong-bo).
- `extends Thread`: mỗi lần chạy một thread mới. Quy tắc: viết task là `Runnable`/`Callable`, để `ExecutorService` (hoặc framework) chọn thread.
- Chỉ `thread.start()` mới yêu cầu JVM tạo OS thread mới rồi gọi `run()` trên đó. Lỗi gọi `run()` im lặng, chỉ chậm; tên thread in ra có thể là tên thread gọi.
- Một object `Thread` chỉ `start()` được **một lần**; muốn chạy lại thì tạo thread mới, tốt hơn là nộp task vào executor.
::::

::::deep[Bảng 6 trạng thái của thread]
Không có RUNNING, I/O vẫn là RUNNABLE, BLOCKED chỉ dành cho `synchronized`.

| Trạng thái | Nghĩa | Vào bằng cách nào |
| --- | --- | --- |
| `NEW` | Đã tạo object, chưa `start()` | `new Thread(...)` |
| `RUNNABLE` | Đang chạy **hoặc** sẵn sàng chạy, chờ OS cấp CPU | `start()` |
| `BLOCKED` | Chờ vào một khối `synchronized` mà thread khác đang giữ monitor | `synchronized` bị tranh chấp |
| `WAITING` | Chờ không thời hạn đến khi thread khác đánh thức | `wait()`, `join()`, `LockSupport.park()` (cũng là cách `ReentrantLock.lock()` chờ) |
| `TIMED_WAITING` | Như WAITING nhưng có hạn | `sleep(ms)`, `wait(ms)`, `join(ms)`, `parkNanos` |
| `TERMINATED` | `run()` đã kết thúc (bình thường hoặc do exception) | Hết `run()` |

Thread chặn trên I/O (socket, file) báo `RUNNABLE` vì đang ở native code: xem thread dump đừng nghĩ "RUNNABLE = đang đốt CPU". Thread chờ `ReentrantLock` hiện `WAITING`.
::::

::::deep[Demo tạo đủ cả 6 trạng thái và bẫy đọc trạng thái]
```java
public class ThreadStates {
    private static final Object LOCK = new Object();

    public static void main(String[] args) throws Exception {
        Thread sleeper = new Thread(() -> {
            try {
                Thread.sleep(500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        System.out.println("1. " + sleeper.getState());          // NEW
        sleeper.start();
        Thread.sleep(100);
        System.out.println("2. " + sleeper.getState());          // TIMED_WAITING

        Thread blocked = new Thread(() -> {
            synchronized (LOCK) { /* cần LOCK mà main đang giữ */ }
        });
        Thread waiter = new Thread(() -> {
            try {
                sleeper.join();                                    // chờ không giới hạn
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        synchronized (LOCK) {
            blocked.start();
            waiter.start();
            Thread.sleep(100);
            System.out.println("3. " + blocked.getState());      // BLOCKED
            System.out.println("4. " + waiter.getState());       // WAITING
        }

        Thread spinner = new Thread(() -> {
            long end = System.nanoTime() + 300_000_000L;
            while (System.nanoTime() < end) { /* bận tính toán */ }
        });
        spinner.start();
        Thread.sleep(50);
        System.out.println("5. " + spinner.getState());          // RUNNABLE

        sleeper.join();
        waiter.join();
        blocked.join();
        spinner.join();
        System.out.println("6. " + sleeper.getState());          // TERMINATED
    }
}
```

:::pitfall[`getState()` ngay sau `start()` không chắc là `RUNNABLE`]{level=junior}
Nhiều ví dụ gọi `t.start()` rồi in `t.getState()` và ghi "RUNNABLE". Không được bảo đảm: lúc main đọc, thread mới có thể chưa được lập lịch (`RUNNABLE`), đã tới `sleep()` (`TIMED_WAITING`) hoặc đã xong (`TERMINATED`). Thứ tự giữa hai thread không đồng bộ là không xác định.

Tương tự, `Thread.sleep(100)` "cho chắc thread kia đã tới chỗ X" chỉ ổn trong demo. Trong test và code thật, đồng bộ bằng công cụ có ngữ nghĩa rõ: `CountDownLatch`, `join()`, `Future.get()`.
:::

- Đang chạy trên CPU hay xếp hàng chờ CPU đều là `RUNNABLE`. `Thread.getState()` trả một trong 6 giá trị. `ReentrantLock` chờ bằng `LockSupport.park`.
::::

::::deep[`sleep`, `join`, `wait` và `interrupt`: bảng, demo, bẫy]
`sleep` tạm dừng thread hiện tại, `join` chờ thread khác xong; dừng thread chỉ có `interrupt()`, và thread kia phải tự hợp tác.

| Method | Điểm cần nhớ |
| --- | --- |
| `Thread.sleep(ms)` | **Không nhả** lock đang giữ |
| `t.join()` / `t.join(ms)` | Sau khi trả về, mọi thứ `t` ghi đều thấy được (happens-before, [phần 2](/posts/race-condition-volatile-deadlock)) |
| `obj.wait()` / `obj.notifyAll()` | Phải giữ monitor; `wait()` **nhả** monitor; code mới dùng `BlockingQueue`, `CountDownLatch`, `CompletableFuture` |

**Interrupt: cách duy nhất để dừng thread một cách lịch sự**

`Thread.stop()` có thể bỏ dở thread giữa chừng và làm hỏng dữ liệu: từ JDK 20 nó chỉ ném `UnsupportedOperationException`, JDK 26 xoá hẳn. A gọi `b.interrupt()` để bật **cờ interrupt** của B; B tự kiểm tra và tự dừng.

| B đang làm gì | Chuyện gì xảy ra |
| --- | --- |
| Chặn trong `sleep`, `wait`, `join`, `BlockingQueue.take/poll`... | Method ném `InterruptedException` **và xoá cờ** |
| Đang tính toán | Không gì cả, tới khi B tự kiểm tra `Thread.currentThread().isInterrupted()` |
| I/O cổ điển trên socket (`InputStream.read`) | Không phản ứng; phải đóng socket hoặc đặt timeout |

```java
import java.util.concurrent.*;

public class Interruption {
    static void pollQueue(BlockingQueue<String> queue) {
        while (!Thread.currentThread().isInterrupted()) {
            try {
                String job = queue.poll(1, TimeUnit.SECONDS);
                if (job != null) System.out.println("processing " + job);
            } catch (InterruptedException e) {
                // sleep/poll/wait xoá cờ interrupt khi ném exception -> bật lại
                Thread.currentThread().interrupt();
                System.out.println("interrupted, cleaning up");
            }
        }
        System.out.println("worker exits, flag = " + Thread.currentThread().isInterrupted());
    }

    public static void main(String[] args) throws Exception {
        BlockingQueue<String> queue = new LinkedBlockingQueue<>();
        Thread worker = new Thread(() -> pollQueue(queue), "poller");
        worker.start();
        queue.put("job-1");
        Thread.sleep(200);
        worker.interrupt();
        worker.join(2000);
        System.out.println("worker state = " + worker.getState());
    }
}
// processing job-1
// interrupted, cleaning up
// worker exits, flag = true
// worker state = TERMINATED
```

:::pitfall[Bắt `InterruptedException` rồi chỉ `printStackTrace()` là nuốt mất yêu cầu dừng]{level=mid}
JVM đã **xoá cờ** khi ném exception; chỉ log rồi đi tiếp thì `shutdownNow()` không dừng được task, app tắt chậm hoặc treo. Hai cách đúng: khai báo `throws InterruptedException`, hoặc gọi `Thread.currentThread().interrupt()` để **bật lại cờ** rồi thoát.
:::
::::

::::deep[Thêm về interrupt]
- Java không có cách an toàn để "giết" thread: `Thread.stop()` có thể bỏ dở giữa chừng. Thay vào đó là **hợp tác**.
- Khi `sleep`/`wait`/`poll` ném `InterruptedException`, `catch` chỉ log rồi đi tiếp là tín hiệu "hãy dừng" mất. Nuốt cờ thì vòng `while (!isInterrupted())` chạy tiếp. Cách 1 để caller quyết định; cách 2 dùng khi không ném tiếp được (ví dụ trong `Runnable.run()`).
- Tuyệt đối không bọc thành `RuntimeException` mà không bật lại cờ.
- `wait()`/`notifyAll()` là chờ/đánh thức cấp thấp trên monitor của `obj`.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết code tạo thread chạy được ngay; thứ nó hay bỏ sót là đường dừng, timeout và chỗ đồng bộ bằng `sleep`.

**Giao cho AI:** viết demo tạo đủ 6 trạng thái, sinh test shutdown cho worker, tóm tắt thread dump 500 thread thành nhóm theo trạng thái và stack trace.

**Tự kiểm trong code AI viết:**

- [ ] Không có `new Thread(...)` trong đường xử lý request; thread đến từ executor có giới hạn.
- [ ] Mọi `catch (InterruptedException e)` hoặc ném tiếp, hoặc gọi `Thread.currentThread().interrupt()`.
- [ ] Không bọc `InterruptedException` thành `RuntimeException` mà quên bật lại cờ.
- [ ] Không gọi `run()` ở chỗ định chạy song song.
- [ ] Test không dùng `Thread.sleep` để chờ; dùng `join`, `CountDownLatch`, `Future.get(timeout)`.
- [ ] `Future.get()` luôn có timeout; I/O chặn có read timeout.
- [ ] Thread được đặt tên để đọc được thread dump.

**Prompt mẫu:**

```text
Đây là worker đọc BlockingQueue chạy trong pod có 30 giây để tắt.
1. Liệt kê mọi chỗ có thể chặn (poll, take, sleep, I/O) và mỗi chỗ phản ứng thế nào với interrupt.
2. Chỉ ra mọi catch InterruptedException làm mất cờ interrupt.
3. Viết test JUnit: gọi shutdownNow(), awaitTermination(2s) phải trả true.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện đọc và phán đoán: duyệt worker AI viết, đọc thread dump, duyệt một test chập chờn.

### Bài 1: Duyệt worker "tắt sạch" AI viết

AI sinh worker dưới đây kèm mô tả "dừng sạch khi gọi `shutdownNow()`". Khi deploy, pod luôn bị giết sau 30 giây. Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
public void run() {
    while (true) {
        try {
            String job = queue.take();
            process(job);
        } catch (InterruptedException e) {
            log.warn("interrupted, continue", e);
        }
    }
}
```

::::deep[Lời giải Bài 1]
- Lỗi: `take()` ném `InterruptedException` **và xoá cờ**; `catch` chỉ log rồi quay lại `while (true)`, nên yêu cầu dừng mất hẳn. Vòng lặp cũng không bao giờ kiểm tra cờ.
- Test: nộp worker vào `Executors.newSingleThreadExecutor()`, gọi `shutdownNow()`, rồi `assertTrue(pool.awaitTermination(2, TimeUnit.SECONDS))`. Code hiện tại làm test đỏ.
- Sửa: `while (!Thread.currentThread().isInterrupted())`, và trong `catch` gọi `Thread.currentThread().interrupt()` rồi `return` (hoặc `break`). Nếu `process(job)` gọi HTTP, đặt read timeout, vì interrupt không cắt được socket cổ điển.
::::

### Bài 2: Đọc thread dump

API chậm dần, p99 từ 200 ms lên 30 s. CPU 4%. Thread dump: 200/200 thread `http-nio-8080-exec-*` đều `RUNNABLE`, đỉnh stack là `sun.nio.ch.NioSocketImpl.read` bên dưới một lời gọi tới service thanh toán. Đồng nghiệp kết luận "200 thread đang đốt CPU, tăng pool lên 400". Bạn chẩn đoán thế nào, làm gì trong 15 phút, sửa gốc ra sao?

::::deep[Lời giải Bài 2]
- `RUNNABLE` gồm cả thread đang chặn trên I/O trong native code; CPU 4% cho thấy không ai đốt CPU. Cả 200 thread đang chờ service thanh toán trả lời.
- Tăng pool lên 400 chỉ thêm 200 thread cùng chờ, và dồn thêm tải lên service đang chậm.
- 15 phút: chụp 2–3 dump cách nhau vài giây để chắc không có tiến triển, rồi xem dashboard của service thanh toán. Bật circuit breaker hoặc trả lỗi nhanh cho luồng thanh toán để cứu các API khác.
- Sửa gốc: đặt connect và read timeout cho HTTP client, giới hạn số lời gọi đồng thời tới service đó (bulkhead), xem [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

### Bài 3: Duyệt một test AI viết

AI viết test cho class `StartVsRun` (mục 4), báo "đã chạy 10 lần đều xanh":

```java
Thread t = new Thread(task, "worker-1");
t.start();
assertEquals(Thread.State.RUNNABLE, t.getState());
Thread.sleep(100);           // chờ task xong
assertEquals(Thread.State.TERMINATED, t.getState());
t.start();                   // mong IllegalThreadStateException
```

Test có gì sai, và output đúng của demo `StartVsRun` là gì?

::::deep[Lời giải Bài 3]
- `getState()` ngay sau `start()` không được bảo đảm là `RUNNABLE`: thread mới có thể đã tới `sleep()` hoặc đã xong. Test xanh 10 lần trên laptop vẫn đỏ trên CI chậm.
- `Thread.sleep(100)` không phải đồng bộ; dùng `t.join()` rồi mới kiểm `TERMINATED`.
- `start()` lần hai nên viết `assertThrows(IllegalThreadStateException.class, t::start)`.

Chính là demo `StartVsRun` ở mục 2. `run()` in `main`; `start()` in `worker-1`; `start()` lần hai ném `IllegalThreadStateException` vì thread đã `TERMINATED` và một `Thread` chỉ start được một lần. Trạng thái: trước `start()` là `NEW`, sau `join()` là `TERMINATED`; ngay sau `start()` thì **không đoán chắc được** (xem pitfall ở mục 3).
::::

## Ghi nhớ

- [ ] Process và thread khác nhau ở bộ nhớ, chi phí tạo, cách giao tiếp.
- [ ] Concurrency khác parallelism; khi nào thêm thread vô ích.
- [ ] Vì sao `run()` không tạo thread mới, vì sao `start()` lần hai ném exception.
- [ ] 6 trạng thái; vì sao thread chờ I/O vẫn là RUNNABLE.
- [ ] Hai cách xử lý đúng `InterruptedException`.
- [ ] Viết task là `Runnable`/`Callable`, để executor chọn thread.
- [ ] Duyệt code đa luồng AI viết theo checklist ở mục 5: đường dừng, timeout, không đồng bộ bằng `sleep`.

Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

::::deep[Tham khảo]
- [`Thread` trong Java SE 20](https://docs.oracle.com/en/java/javase/20/docs/api/java.base/java/lang/Thread.html#stop()): `stop()` luôn ném `UnsupportedOperationException`.
- [`Thread` trong Java SE 26](https://docs.oracle.com/en/java/javase/26/docs/api/java.base/java/lang/Thread.html): không còn `stop()`; thay đổi là [JDK-8368226](https://bugs.openjdk.org/browse/JDK-8368226).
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
