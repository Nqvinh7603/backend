---
title: "Thread trong Java: tạo thread, vòng đời và interrupt"
description: "Process và thread, concurrency và parallelism, Thread/Runnable/Callable, start vs run, 6 trạng thái của thread, sleep/join và cách dừng thread bằng interrupt."
date: 2026-11-17
area: concurrency
level: junior
kind: concept
series: backend-fundamentals
tags: [thread-lifecycle, runnable, callable, start-vs-run, interrupt]
---

> Cụm bài **Thread và concurrency trong Java**: **1. Tạo thread và vòng đời** · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread)

Một backend Java luôn chạy nhiều việc cùng lúc: Tomcat phục vụ hàng trăm request song song, HikariCP giữ một pool connection, `@Scheduled` chạy job nền, Kafka consumer poll message. Tất cả đều là **thread**. Phần lớn thời gian framework lo giúp ta, nhưng khi có sự cố (số đếm bị lệch, app treo cứng, OOM vì hàng đợi phình to, request của người A thấy dữ liệu của người B) thì người hiểu thread mới tìm ra nguyên nhân.

Đây là phần 1 của cụm bài, đi qua nền tảng: process và thread khác nhau thế nào, tạo thread bằng `Thread`, `Runnable`, `Callable`, sáu trạng thái của thread và cách điều khiển thread bằng `sleep`, `join`, `interrupt`. [Phần 2](/posts/race-condition-volatile-deadlock) nói về race condition, `volatile` và deadlock; [phần 3](/posts/executorservice-va-virtual-thread) về thread pool, virtual thread và `ThreadLocal`. Chỉ cần biết Java cơ bản và [exception](/posts/exception-trong-java). Mọi đoạn code demo đều đã chạy thử trên JDK 21.

## 1. Process, thread, concurrency và parallelism

**Process** là một chương trình đang chạy, được hệ điều hành cấp một vùng nhớ riêng (heap, code, file descriptor). Hai process không đọc được bộ nhớ của nhau, muốn nói chuyện phải qua socket, pipe, file. Hệ điều hành quản lý process, thread, scheduler và context switch thế nào được giải thích ở [Hệ điều hành cho backend: kernel, system call, process và thread](/posts/he-dieu-hanh-kernel-process-thread).

**Thread** là một luồng thực thi bên trong process, và là **đơn vị mà hệ điều hành lập lịch** để chạy trên CPU core. Các thread trong cùng process **chia sẻ heap**, mỗi thread có **stack riêng** (biến local, frame của method) và program counter riêng.

| | Process | Thread |
| --- | --- | --- |
| Bộ nhớ | Riêng, tách biệt | Chung heap, stack riêng |
| Chi phí tạo | Lớn (fork, bảng trang mới) | Nhỏ hơn nhiều, nhưng vẫn ~1 MB stack + một OS thread |
| Giao tiếp | IPC: socket, pipe, file | Đọc/ghi chung object trên heap |
| Một cái chết | Process khác không sao | Exception chưa bắt chỉ giết thread đó, nhưng hỏng dữ liệu chung thì ảnh hưởng cả process |

Ví dụ "vừa nghe nhạc, vừa lướt web, vừa tải file" thường được dùng để giải thích đa luồng, nhưng đó thật ra là ba **process** khác nhau. Ví dụ đúng cho thread: trong **một** trình duyệt, một thread vẽ giao diện, một thread tải ảnh, một thread chạy JavaScript; hoặc trong **một** JVM, mỗi request HTTP được một thread của Tomcat xử lý.

Hai khái niệm hay bị lẫn:

- **Concurrency** (đồng thời): nhiều việc *đang dở dang* cùng lúc, có thể xen kẽ nhau trên một core. Là chuyện **cấu trúc** chương trình.
- **Parallelism** (song song): nhiều việc *thực sự chạy cùng một thời điểm* trên nhiều core. Là chuyện **thực thi**.

Một server 2 core phục vụ 200 request cùng lúc là concurrency cao, parallelism tối đa là 2.

### Khi nào thread giúp được

- **I/O bound** (gọi DB, HTTP, đọc file): thread phần lớn thời gian ngồi chờ. Nhiều thread giúp CPU không rảnh trong lúc chờ. Đây là trường hợp phổ biến nhất ở backend.
- **CPU bound** (nén ảnh, mã hoá, tính toán): thread luôn bận. Số thread vượt quá số core không làm nhanh hơn, chỉ tốn thêm context switch.
- **Giữ phản hồi** (responsiveness): tách việc chậm khỏi thread phải luôn rảnh để phản hồi, ví dụ thread giao diện của app desktop/Android hay event loop của Netty. Ở backend, đó là lý do việc nặng (gửi email, xuất báo cáo) được đẩy sang thread hoặc hàng đợi khác thay vì chạy trên thread đang xử lý request.

Cái giá phải trả: dữ liệu chung bị tranh chấp (race condition), các thread chờ nhau mãi (deadlock), lỗi khó tái hiện vì phụ thuộc thời điểm. [Phần 2](/posts/race-condition-volatile-deadlock) của cụm bài xoay quanh ba thứ đó.

Mỗi chương trình Java khởi động với ít nhất một thread tên `main` chạy method `main`, kèm theo vài thread nền của JVM (GC, JIT compiler, Finalizer, Signal Dispatcher).

## 2. Tạo thread: Thread, Runnable, Callable

### `extends Thread` và `implements Runnable`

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

### Hai thread chạy xen kẽ

Viết theo từng bước: tạo một class `implements Runnable`, override `run()`, tạo object của class đó, truyền vào constructor của `Thread`, rồi gọi `start()`. Ví dụ dưới chạy hai việc đếm ngược trên hai thread, mỗi vòng nghỉ một chút bằng `Thread.sleep` để thấy chúng xen kẽ nhau:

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

Điều cần thấy: `main` in dòng của nó trước cả hai thread kia, vì `start()` trả về ngay chứ không chờ `run()` chạy xong. Thứ tự giữa `download` và `resize` do bộ lập lịch của hệ điều hành quyết định: ở lần chạy này `resize 3` in trước `download 3` dù `download` được start trước. Đổi máy, đổi tải, thứ tự có thể khác. Đừng viết code dựa vào thứ tự đó; muốn chờ một thread xong thì dùng `join()` (mục 4).

### `Callable` và `Future`: khi cần kết quả

`Runnable.run()` không trả về giá trị và không được ném checked exception. `Callable<V>.call()` trả về `V` và được phép `throws Exception`. Callable không truyền thẳng vào `new Thread(...)` được, mà đưa cho một `ExecutorService` ([phần 3](/posts/executorservice-va-virtual-thread)), nhận lại một `Future<V>`:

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

- `get()` chặn đến khi có kết quả. Luôn dùng bản có timeout ở code production.
- Exception trong task được gói vào `ExecutionException`, lấy lỗi gốc bằng `getCause()`.
- `cancel(true)` gửi interrupt vào thread đang chạy task (task phải tôn trọng interrupt thì mới dừng thật, xem mục 4).
- Muốn ghép nhiều bước bất đồng bộ (gọi A rồi B, gộp kết quả) thì dùng `CompletableFuture`; `Future` thuần chỉ có `get()` chặn.

:::tradeoff[`extends Thread` vs `Runnable` vs `Callable`]{level=junior}
- **`extends Thread`**: gộp "việc cần làm" với "cơ chế chạy" vào một class. Mất quyền kế thừa class khác, không đưa vào thread pool một cách tự nhiên được, mỗi lần chạy phải tạo thread mới. Gần như không dùng trong code ứng dụng.
- **`Runnable`**: chỉ mô tả việc cần làm, không kết quả, không checked exception. Chạy được bằng `new Thread(r)`, `executor.execute(r)`, virtual thread. Hợp cho việc kiểu "bắn và quên".
- **`Callable<V>`**: như Runnable nhưng trả kết quả và được ném checked exception; nộp qua `ExecutorService.submit` để lấy `Future<V>`.

Quy tắc: viết task là `Runnable`/`Callable`, để `ExecutorService` (hoặc framework) quyết định chạy trên thread nào. Code production hiếm khi gọi `new Thread()` trực tiếp.
:::

### `start()` và `run()`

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
`thread.run()` chỉ là một lời gọi method bình thường: code chạy **trên thread hiện tại**, tuần tự, không có gì song song. Chỉ `thread.start()` mới yêu cầu JVM tạo một OS thread mới rồi gọi `run()` trên thread đó. Lỗi này không báo gì cả, chương trình vẫn đúng kết quả, chỉ chậm và mất tính song song; dấu hiệu là `Thread.currentThread().getName()` trong task in ra `main` hoặc tên thread gọi.

Thêm nữa: một object `Thread` chỉ `start()` được **một lần**. Gọi lần hai ném `IllegalThreadStateException`, kể cả khi thread đã chạy xong. Muốn chạy lại thì tạo thread mới, hoặc tốt hơn là nộp task vào một executor.
:::

## 3. Vòng đời: 6 trạng thái của thread

`Thread.getState()` trả về một trong 6 giá trị của enum `Thread.State`:

| Trạng thái | Nghĩa | Vào bằng cách nào |
| --- | --- | --- |
| `NEW` | Đã tạo object, chưa `start()` | `new Thread(...)` |
| `RUNNABLE` | Đang chạy **hoặc** sẵn sàng chạy, chờ OS cấp CPU | `start()` |
| `BLOCKED` | Chờ vào một khối `synchronized` mà thread khác đang giữ monitor | `synchronized` bị tranh chấp |
| `WAITING` | Chờ không thời hạn đến khi thread khác đánh thức | `wait()`, `join()`, `LockSupport.park()` (cũng là cách `ReentrantLock.lock()` chờ) |
| `TIMED_WAITING` | Như WAITING nhưng có hạn | `sleep(ms)`, `wait(ms)`, `join(ms)`, `parkNanos` |
| `TERMINATED` | `run()` đã kết thúc (bình thường hoặc do exception) | Hết `run()` |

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

Demo tạo ra đủ cả 6 trạng thái:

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

Vài chi tiết mà người phỏng vấn hay hỏi:

- Java **không** có trạng thái "RUNNING" riêng. Đang chạy trên CPU hay đang xếp hàng chờ CPU đều là `RUNNABLE`.
- Thread đang **chặn trên I/O** (đọc socket, đọc file) vẫn báo `RUNNABLE`, vì với JVM nó đang ở trong native code. Khi xem thread dump, đừng nghĩ "RUNNABLE = đang đốt CPU".
- `BLOCKED` chỉ dành cho `synchronized`. Thread chờ `ReentrantLock` hiện `WAITING` (vì lock dùng `LockSupport.park`).

:::pitfall[`getState()` ngay sau `start()` không chắc là `RUNNABLE`]{level=junior}
Nhiều ví dụ gọi `t.start()` rồi in `t.getState()` và chú thích "RUNNABLE". Kết quả đó không được bảo đảm: lúc main đọc trạng thái, thread mới có thể chưa được lập lịch (vẫn `RUNNABLE`), nhưng cũng có thể đã chạy tới `sleep()` (`TIMED_WAITING`) hoặc đã chạy xong (`TERMINATED`). Thứ tự giữa hai thread không có đồng bộ là không xác định.

Tương tự, dùng `Thread.sleep(100)` "cho chắc thread kia đã tới chỗ X" chỉ ổn trong demo. Trong test và code thật, hãy đồng bộ bằng công cụ có ngữ nghĩa rõ: `CountDownLatch`, `join()`, `Future.get()`.
:::

## 4. Điều khiển thread: `sleep`, `join`, `interrupt`

- `Thread.sleep(ms)`: tạm dừng thread **hiện tại**. **Không nhả** lock nào đang giữ.
- `t.join()` / `t.join(ms)`: thread hiện tại chờ `t` kết thúc. Ngoài việc chờ, `join` còn bảo đảm mọi thứ `t` đã ghi đều nhìn thấy được sau khi `join` trả về (happens-before, xem [phần 2](/posts/race-condition-volatile-deadlock)).
- `obj.wait()` / `obj.notifyAll()`: cơ chế chờ/đánh thức cấp thấp, phải gọi khi đang giữ monitor của `obj`; `wait()` **nhả** monitor trong lúc chờ. Code mới gần như không cần dùng trực tiếp, đã có `BlockingQueue`, `CountDownLatch`, `CompletableFuture`.

### Interrupt: cách duy nhất để dừng thread một cách lịch sự

Java không có cách an toàn để "giết" một thread (`Thread.stop()` đã bị khoá hẳn vì nó có thể bỏ dở giữa chừng và làm hỏng dữ liệu). Thay vào đó là **hợp tác**: thread A gọi `b.interrupt()` để bật **cờ interrupt** của B; B có trách nhiệm kiểm tra cờ và tự dừng.

- Nếu B đang chặn trong `sleep`, `wait`, `join`, `BlockingQueue.take/poll`... thì method đó ném `InterruptedException` **và xoá cờ**.
- Nếu B đang tính toán, không có gì xảy ra cho tới khi B tự kiểm tra `Thread.currentThread().isInterrupted()`.
- I/O cổ điển trên socket (`InputStream.read`) không phản ứng với interrupt; phải đóng socket hoặc đặt timeout.

Mẫu worker làm đúng:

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
Khi `sleep`/`wait`/`poll` ném `InterruptedException`, JVM đã **xoá cờ interrupt**. Nếu `catch` chỉ in log rồi đi tiếp, thông tin "có người muốn thread này dừng" biến mất: vòng lặp `while (!isInterrupted())` chạy tiếp, `shutdownNow()` của executor không dừng được task, app tắt chậm hoặc treo.

Chỉ có hai cách xử lý đúng:
1. Khai báo `throws InterruptedException` và để nó bay lên cho caller quyết định.
2. Nếu không ném tiếp được (ví dụ trong `Runnable.run()`), gọi `Thread.currentThread().interrupt()` để **bật lại cờ**, rồi thoát khỏi việc đang làm.

Tuyệt đối không bọc nó thành `RuntimeException` mà không bật lại cờ.
:::

## Bài tập

### Bài 1: Đoán output và trạng thái

Đề (diễn đạt lại): cho một đoạn code tạo thread, gọi `run()`, rồi `start()`, rồi `start()` lần nữa sau `join()`; in tên thread trong task và trạng thái thread ở từng bước. Đoán output.

Lời giải: chính là demo `StartVsRun` ở mục 2. `run()` in `main`; `start()` in `worker-1`; `start()` lần hai ném `IllegalThreadStateException` vì thread đã `TERMINATED` và một `Thread` chỉ start được một lần. Nếu in trạng thái: trước `start()` là `NEW`, sau `join()` là `TERMINATED`; còn ngay sau `start()` thì **không đoán chắc được** (xem pitfall ở mục 3).

## Câu hỏi phỏng vấn

### Junior

:::interview[Process và thread khác nhau thế nào?]{level=junior}
Process là chương trình đang chạy với vùng nhớ riêng, cô lập với process khác. Thread là luồng thực thi bên trong process và là đơn vị hệ điều hành lập lịch; các thread chung heap nhưng mỗi thread có stack riêng. Thread rẻ hơn và giao tiếp nhanh hơn (đọc chung object) nhưng vì chung bộ nhớ nên phải đồng bộ cẩn thận.
:::

:::interview[`start()` và `run()` khác nhau thế nào?]{level=junior}
`start()` yêu cầu JVM tạo thread mới và gọi `run()` trên thread đó. Gọi `run()` trực tiếp chỉ là gọi method bình thường trên thread hiện tại, không có gì song song. `start()` chỉ gọi được một lần cho mỗi object `Thread`, lần hai ném `IllegalThreadStateException`.
:::

:::interview[`Runnable` và `Callable` khác nhau thế nào? Vì sao nên dùng thay cho `extends Thread`?]{level=junior}
`Runnable.run()` không trả kết quả, không ném checked exception. `Callable<V>.call()` trả `V`, được ném exception, nộp qua `ExecutorService.submit` để nhận `Future<V>`. Cả hai tách "việc cần làm" khỏi "thread chạy nó", nên dùng được với thread pool, virtual thread và không chiếm mất quyền kế thừa class, khác với `extends Thread`.
:::

:::interview[Thread trong Java có những trạng thái nào?]{level=junior}
Sáu trạng thái: `NEW` (chưa start), `RUNNABLE` (đang chạy hoặc chờ CPU, kể cả đang chặn trên I/O), `BLOCKED` (chờ vào `synchronized`), `WAITING` (`wait`, `join`, `park` không hạn), `TIMED_WAITING` (`sleep`, các bản có timeout), `TERMINATED` (đã xong). Không có trạng thái RUNNING riêng.
:::

### Mid

:::interview[`sleep()` và `wait()` khác nhau thế nào?]{level=mid}
`Thread.sleep` là static, tạm dừng thread hiện tại, **không nhả** lock đang giữ, gọi ở đâu cũng được. `obj.wait()` phải gọi khi đang giữ monitor của `obj` (nếu không sẽ ném `IllegalMonitorStateException`), **nhả** monitor trong lúc chờ và chờ `notify`/`notifyAll` hoặc hết hạn. `wait` phải đặt trong vòng `while (!condition)` vì có thể bị đánh thức giả (spurious wakeup). Code mới nên dùng `BlockingQueue`, `CountDownLatch`, `Condition` thay vì wait/notify.
:::

:::interview[Xử lý `InterruptedException` thế nào cho đúng?]{level=mid}
Hoặc ném tiếp (`throws InterruptedException`), hoặc nếu không ném được thì gọi `Thread.currentThread().interrupt()` để bật lại cờ (vì method chặn đã xoá cờ khi ném) rồi dừng việc đang làm. Không bao giờ nuốt lỗi bằng `catch` rỗng hoặc chỉ log, vì như vậy `shutdownNow()`, `Future.cancel(true)` không dừng được task.
:::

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

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
