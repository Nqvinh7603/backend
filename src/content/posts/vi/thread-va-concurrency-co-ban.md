---
title: "Thread trong Java: vòng đời, race condition, deadlock, ExecutorService và virtual thread"
description: "Từ process vs thread, start vs run, 6 trạng thái thread, interrupt đúng cách, race condition, volatile, deadlock đến thread pool, rejection policy, shutdown và virtual thread Java 21."
date: 2026-11-17
area: concurrency
level: mid
kind: concept
series: backend-fundamentals
tags: [thread-lifecycle, race-condition, volatile, deadlock, executorservice, virtual-threads]
---

Một backend Java luôn chạy nhiều việc cùng lúc: Tomcat phục vụ hàng trăm request song song, HikariCP giữ một pool connection, `@Scheduled` chạy job nền, Kafka consumer poll message. Tất cả đều là **thread**. Phần lớn thời gian framework lo giúp ta, nhưng khi có sự cố (số đếm bị lệch, app treo cứng, OOM vì hàng đợi phình to, request của người A thấy dữ liệu của người B) thì người hiểu thread mới tìm ra nguyên nhân.

Bài này đi từ nền tảng (thread là gì, tạo và điều khiển thread) đến những thứ dùng hằng ngày ở production: race condition, `volatile`, deadlock, thread pool, cách tắt pool, virtual thread (Java 21) và rò rỉ `ThreadLocal`. Mọi đoạn code demo đều đã chạy thử trên JDK 21.

## 1. Process, thread, concurrency và parallelism

**Process** là một chương trình đang chạy, được hệ điều hành cấp một vùng nhớ riêng (heap, code, file descriptor). Hai process không đọc được bộ nhớ của nhau, muốn nói chuyện phải qua socket, pipe, file.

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

Cái giá phải trả: dữ liệu chung bị tranh chấp (race condition), các thread chờ nhau mãi (deadlock), lỗi khó tái hiện vì phụ thuộc thời điểm. Phần còn lại của bài xoay quanh ba thứ đó.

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

### `Callable` và `Future`: khi cần kết quả

`Runnable.run()` không trả về giá trị và không được ném checked exception. `Callable<V>.call()` trả về `V` và được phép `throws Exception`. Callable không truyền thẳng vào `new Thread(...)` được, mà đưa cho một `ExecutorService` (mục 8), nhận lại một `Future<V>`:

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
- `t.join()` / `t.join(ms)`: thread hiện tại chờ `t` kết thúc. Ngoài việc chờ, `join` còn bảo đảm mọi thứ `t` đã ghi đều nhìn thấy được sau khi `join` trả về (happens-before, mục 6).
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

## 5. Race condition: khi nhiều thread cùng sửa một biến

```java
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.LongAdder;

public class RaceCondition {
    static final int THREADS = 4;
    static final int PER_THREAD = 1_000_000;

    static int unsafeCount = 0;

    static int syncCount = 0;
    static synchronized void syncIncrement() { syncCount++; }

    static final AtomicInteger atomicCount = new AtomicInteger();
    static final LongAdder adder = new LongAdder();

    static void runInParallel(Runnable increment) throws InterruptedException {
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < THREADS; i++) {
            Thread t = new Thread(() -> {
                for (int j = 0; j < PER_THREAD; j++) increment.run();
            });
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) t.join();
    }

    public static void main(String[] args) throws InterruptedException {
        runInParallel(() -> unsafeCount++);
        runInParallel(RaceCondition::syncIncrement);
        runInParallel(atomicCount::incrementAndGet);
        runInParallel(adder::increment);

        System.out.println("expected     = " + THREADS * PER_THREAD);
        System.out.println("unsafe       = " + unsafeCount);
        System.out.println("synchronized = " + syncCount);
        System.out.println("atomic       = " + atomicCount.get());
        System.out.println("LongAdder    = " + adder.sum());
    }
}
// expected     = 4000000
// unsafe       = 1252965   (mỗi lần chạy ra một số khác)
// synchronized = 4000000
// atomic       = 4000000
// LongAdder    = 4000000
```

Vì sao mất gần 70% lượt cộng? `count++` thật ra là ba bước: **đọc** `count` vào thanh ghi, **cộng 1**, **ghi** lại. Hai thread cùng đọc giá trị 10, cùng cộng thành 11, cùng ghi 11: hai lần tăng nhưng chỉ được một. Đây là **race condition**: kết quả phụ thuộc vào thứ tự xen kẽ của các thread. (Bài [Java cơ bản](/posts/java-co-ban) có nhắc chuyện `i++` không atomic, đây là bản demo đầy đủ.)

Có hai dạng race hay gặp:
- **Read-modify-write**: `count++`, `balance -= amount`, `map.put(k, map.get(k) + 1)`.
- **Check-then-act**: `if (stock > 0) stock--`, `if (!map.containsKey(k)) map.put(k, v)`, "kiểm tra username tồn tại rồi insert". Mỗi bước có thể đúng, nhưng giữa bước kiểm tra và bước hành động, thread khác đã thay đổi trạng thái.

Ba cách sửa trong demo:

- **`synchronized`**: mỗi object có một **monitor** (intrinsic lock). Chỉ một thread được ở trong khối `synchronized` của cùng một monitor tại một thời điểm; thread khác vào trạng thái `BLOCKED`. Method `static synchronized` khoá trên `RaceCondition.class`, method thường khoá trên `this`. Khoá là **reentrant**: thread đang giữ có thể vào lại.
- **`AtomicInteger`**: dùng lệnh CPU **compare-and-swap (CAS)**: "nếu giá trị vẫn là 10 thì ghi 11, nếu không thì báo thất bại để thử lại". Không chặn thread nào.
- **`LongAdder`**: chia bộ đếm thành nhiều ô, mỗi thread cộng vào ô của mình, khi đọc thì cộng tổng. Nhanh nhất khi nhiều thread cùng ghi liên tục (metrics, rate counter), nhưng `sum()` không phải snapshot nguyên tử.

:::tradeoff[`synchronized` vs `AtomicInteger` vs `LongAdder` cho trạng thái dùng chung]{level=mid}
- **`synchronized` (hoặc `ReentrantLock`)**: bảo vệ được **nhiều biến cùng lúc** và cả chuỗi check-then-act (`if (stock > 0) stock--`). Đơn giản, dễ đọc. Cái giá: thread phải chờ nhau khi tranh chấp cao; giữ lock trong lúc gọi I/O sẽ làm cả hệ thống chậm theo.
- **`AtomicInteger`/`AtomicLong`/`AtomicReference`**: lock-free nhờ CAS, rất nhanh cho **một biến**. Check-then-act phải viết thành vòng CAS (`compareAndSet`, `updateAndGet`). Không ghép được hai biến atomic thành một thao tác nguyên tử.
- **`LongAdder`**: nhanh nhất khi rất nhiều thread cùng **cộng**, đổi lại tốn bộ nhớ hơn và đọc tổng không nguyên tử. Hợp cho metrics, không hợp cho logic "nếu còn hàng thì trừ".

Chọn theo thứ tự: không chia sẻ trạng thái (mỗi thread dữ liệu riêng, hoặc object bất biến) > một biến thì atomic > nhiều biến hoặc logic phức tạp thì lock > trạng thái phải đúng giữa nhiều instance của app thì lock/constraint ở **database**, vì lock trong JVM không có tác dụng giữa hai pod.
:::

:::pitfall[`synchronized` và `ReentrantLock` không loại trừ lẫn nhau]{level=mid}
`synchronized (account)` dùng monitor ẩn của object; `account.lock.lock()` dùng một object `ReentrantLock` riêng. Hai cơ chế không biết gì về nhau. Nếu một đường code chuyển tiền dùng `synchronized` còn đường khác dùng `ReentrantLock` trên cùng tài khoản, hai thread có thể sửa `balance` cùng lúc. Khi viết demo cho bài này, trộn hai kiểu khoá cho 100.000 lần chuyển giữa 5 tài khoản, tổng tiền từ 5.000 thành 6.051.

Một trạng thái chỉ được bảo vệ bởi **đúng một** lock, và mọi chỗ đọc/ghi trạng thái đó đều phải dùng lock ấy (kể cả chỗ chỉ đọc). Nên ghi chú rõ "field này được bảo vệ bởi lock nào".
:::

## 6. Visibility, `volatile` và happens-before

Race condition không phải vấn đề duy nhất. Có một vấn đề tinh vi hơn: **thread này ghi, thread kia không thấy**.

```java
public class Visibility {
    static boolean running = true;           // thử thêm volatile

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            long spins = 0;
            while (running) {
                spins++;                         // không có sync, không I/O
            }
            System.out.println("stopped after " + spins + " spins");
        });
        worker.start();
        Thread.sleep(1000);                      // để JIT kịp biên dịch vòng lặp
        running = false;
        System.out.println("main set running = false");
        worker.join(3000);
        System.out.println("worker alive after 3s? " + worker.isAlive());
        System.exit(0);
    }
}
// Không volatile:  main set running = false
//                  worker alive after 3s? true      <- treo vĩnh viễn
// Có volatile:     main set running = false
//                  stopped after 3673716389 spins
//                  worker alive after 3s? false
```

Không có `volatile`, JIT được phép coi `running` không đổi trong vòng lặp (không có gì đồng bộ ở đó) và kéo phép đọc ra ngoài, biến vòng lặp thành `while (true)`. CPU cũng có cache và store buffer riêng từng core. **Java Memory Model (JMM)** chỉ bảo đảm một thread thấy giá trị thread khác ghi nếu giữa hai hành động có quan hệ **happens-before**.

Những quan hệ happens-before hay dùng nhất:

| Quy tắc | Ý nghĩa |
| --- | --- |
| Thứ tự trong một thread | Lệnh trước happens-before lệnh sau, trong cùng thread |
| Monitor | `unlock` một monitor happens-before mọi lần `lock` sau đó trên **cùng** monitor |
| `volatile` | Ghi một biến volatile happens-before mọi lần đọc sau đó của biến ấy |
| `Thread.start()` | Mọi thứ trước `t.start()` thấy được trong thread `t` |
| `Thread.join()` | Mọi thứ thread `t` làm thấy được sau khi `t.join()` trả về |
| Executor, `Future` | Nộp task happens-before lúc task chạy; task kết thúc happens-before `future.get()` trả về |
| Bắc cầu | A hb B và B hb C thì A hb C |

Nhờ quy tắc bắc cầu, `volatile` còn "kéo theo" các biến thường: thread A ghi `config = ...` rồi ghi `volatile ready = true`; thread B đọc thấy `ready == true` thì chắc chắn thấy `config` mới. Đây là cách các class trong `java.util.concurrent` công bố dữ liệu an toàn.

:::pitfall[`volatile` bảo đảm nhìn thấy, không bảo đảm nguyên tử]{level=mid}
`volatile` làm hai việc: mọi lần ghi được thread khác thấy ngay, và chặn compiler/CPU sắp xếp lại lệnh qua phép đọc/ghi đó. Nó **không** biến `count++` thành thao tác nguyên tử: `volatile int count` vẫn mất lượt cộng khi nhiều thread cùng tăng, vì đọc-cộng-ghi vẫn là ba bước có thể xen kẽ.

Dùng `volatile` cho **cờ trạng thái một-người-ghi** (`running`, `shutdownRequested`) hoặc để công bố một reference tới object bất biến. Bộ đếm hay check-then-act thì dùng `AtomicXxx` hoặc lock. Mẫu double-checked locking cho singleton cũng **bắt buộc** `volatile` ở field instance, nếu không thread khác có thể thấy object chưa khởi tạo xong.
:::

## 7. Deadlock

Deadlock xảy ra khi các thread giữ lock và chờ lock của nhau theo vòng tròn, không ai nhả.

```java
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadInfo;
import java.lang.management.ThreadMXBean;

public class Deadlock {
    static final Object ORDERS = new Object();
    static final Object INVENTORY = new Object();

    static void pause() {
        try { Thread.sleep(50); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread checkout = new Thread(() -> {
            synchronized (ORDERS) {
                pause();
                synchronized (INVENTORY) { System.out.println("checkout done"); }
            }
        }, "checkout");
        Thread restock = new Thread(() -> {
            synchronized (INVENTORY) {
                pause();
                synchronized (ORDERS) { System.out.println("restock done"); }
            }
        }, "restock");
        checkout.setDaemon(true);   // để demo thoát được dù 2 thread kẹt mãi
        restock.setDaemon(true);
        checkout.start();
        restock.start();
        Thread.sleep(500);

        ThreadMXBean mx = ManagementFactory.getThreadMXBean();
        long[] ids = mx.findDeadlockedThreads();
        if (ids != null) {
            for (ThreadInfo info : mx.getThreadInfo(ids)) {
                System.out.println(info.getThreadName() + " waits for " + info.getLockName()
                        + " held by " + info.getLockOwnerName());
            }
        }
    }
}
// checkout waits for java.lang.Object@78b66d36 held by restock
// restock waits for java.lang.Object@6f96c77 held by checkout
```

```mermaid
flowchart LR
  C[Thread checkout] -- giữ --> O((ORDERS))
  R[Thread restock] -- giữ --> I((INVENTORY))
  C -. chờ .-> I
  R -. chờ .-> O
```

Deadlock cần đủ **bốn điều kiện** (Coffman): loại trừ lẫn nhau (lock chỉ một người giữ), giữ và chờ (giữ lock này trong khi chờ lock khác), không cưỡng đoạt được (không ai giật lock khỏi tay thread khác), và chờ vòng tròn. Phá **một** điều kiện là đủ tránh deadlock.

### Phát hiện

- `jstack <pid>` hoặc `jcmd <pid> Thread.print`: thread dump có sẵn mục "Found one Java-level deadlock", chỉ rõ thread nào giữ và chờ lock nào, ở dòng code nào:

```text
Found one Java-level deadlock:
=============================
"checkout":
  waiting to lock monitor 0x00000076a36b50a0 (object 0x0000007010375760, a java.lang.Object),
  which is held by "restock"
"restock":
  waiting to lock monitor 0x00000076a36b5180 (object 0x0000007010375750, a java.lang.Object),
  which is held by "checkout"
...
"checkout":
	at Deadlock.lambda$main$0(Deadlock.java:17)
	- waiting to lock <0x0000007010375760> (a java.lang.Object)
	- locked <0x0000007010375750> (a java.lang.Object)
```

- Trong code: `ThreadMXBean.findDeadlockedThreads()` (như demo), có thể gắn vào health check hoặc job giám sát.
- Dấu hiệu ngoài đời: CPU gần 0 nhưng request treo, số thread `BLOCKED` tăng dần. Lấy 2–3 thread dump cách nhau vài giây để phân biệt deadlock (đứng yên) với tranh chấp lock nặng (có tiến triển).

Với deadlock ở **database** (hai transaction khoá row theo thứ tự ngược nhau), DB tự phát hiện và huỷ một transaction; ý tưởng phòng tránh y hệt: cập nhật row theo thứ tự cố định.

### Phòng tránh

```java
// Cách 1: luôn khoá theo một thứ tự toàn cục (ở đây là id tăng dần)
static void transferOrdered(Account from, Account to, long amount) {
    Account first = from.id < to.id ? from : to;
    Account second = first == from ? to : from;
    synchronized (first) {
        synchronized (second) {
            if (from.balance < amount) return;
            from.balance -= amount;
            to.balance += amount;
        }
    }
}

// Cách 2: tryLock có timeout, không lấy đủ thì nhả hết và thử lại
static boolean transferTryLock(Account from, Account to, long amount) throws InterruptedException {
    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
    while (System.nanoTime() < deadline) {
        if (from.lock.tryLock(10, TimeUnit.MILLISECONDS)) {
            try {
                if (to.lock.tryLock(10, TimeUnit.MILLISECONDS)) {
                    try {
                        if (from.balance < amount) return false;
                        from.balance -= amount;
                        to.balance += amount;
                        return true;
                    } finally {
                        to.lock.unlock();
                    }
                }
            } finally {
                from.lock.unlock();
            }
        }
        Thread.sleep(ThreadLocalRandom.current().nextInt(1, 5)); // backoff ngẫu nhiên tránh livelock
    }
    return false;
}
```

Cả hai cách đều đã chạy 100.000 lần chuyển ngẫu nhiên giữa 5 tài khoản trên 8 thread: không treo, tổng tiền giữ nguyên 5.000. (Đầy đủ ở Bài tập 3.)

:::tradeoff[Khoá theo thứ tự cố định vs `tryLock` có timeout để tránh deadlock]{level=mid}
- **Lock ordering**: mọi chỗ cần nhiều lock đều lấy theo cùng một thứ tự toàn cục (theo id, theo tên bảng...). Phá điều kiện "chờ vòng tròn". Đơn giản, không tốn thêm gì lúc chạy, dùng được với `synchronized`. Khó khi các lock không có thứ tự tự nhiên, hoặc khi lock được lấy trong code của thư viện khác mà ta không kiểm soát.
- **`tryLock(timeout)`** (`ReentrantLock`): không lấy được thì nhả lock đang giữ và thử lại, phá điều kiện "giữ và chờ". Chịu được thứ tự lấy lock bất kỳ, có thể báo lỗi thay vì treo vô hạn. Đổi lại code dài hơn, phải `unlock` trong `finally`, và có nguy cơ **livelock** (hai thread cùng nhả rồi cùng thử lại mãi) nên cần backoff ngẫu nhiên.

Tốt hơn cả: thiết kế để không cần giữ nhiều lock cùng lúc (gom trạng thái vào một chỗ, giữ lock thật ngắn, không gọi I/O hay callback lạ trong lúc giữ lock).
:::

## 8. ExecutorService và thread pool

Tạo `new Thread()` cho mỗi việc có ba vấn đề: tạo/huỷ OS thread tốn kém (stack ~1 MB, system call), không có giới hạn (1 vạn request = 1 vạn thread = hết bộ nhớ hoặc vượt giới hạn của OS), và không có chỗ để quản lý chung (đặt tên, bắt lỗi, tắt gọn). **Thread pool** giữ sẵn một số thread và một **hàng đợi** task; `ExecutorService` là interface để nộp task và quản lý vòng đời pool.

```java
ExecutorService pool = ...;
pool.execute(runnable);                 // bắn và quên
Future<T> f = pool.submit(callable);    // lấy kết quả qua Future
List<Future<T>> all = pool.invokeAll(tasks, 2, TimeUnit.SECONDS); // chờ tất cả, có hạn chót
```

### `ThreadPoolExecutor`: các tham số thật sự

Các factory `Executors.newXxx()` chỉ là lối tắt tạo `ThreadPoolExecutor` với tham số mặc định. Ở production nên tự khai báo:

```java
ThreadPoolExecutor pool = new ThreadPoolExecutor(
        2, 4,                                   // corePoolSize = 2, maximumPoolSize = 4
        30, TimeUnit.SECONDS,                   // thread ngoài core rảnh 30s thì bị huỷ
        new ArrayBlockingQueue<>(2),            // hàng đợi CÓ giới hạn
        named("report"),                        // ThreadFactory: đặt tên thread để đọc log/thread dump
        new ThreadPoolExecutor.AbortPolicy());  // khi đầy: ném RejectedExecutionException
```

Thứ tự xử lý khi nộp một task (đây là chỗ nhiều người hiểu sai):

1. Số thread < `core` → tạo thread mới chạy task, kể cả khi thread khác đang rảnh.
2. Đủ `core` thread → **đưa vào hàng đợi**.
3. Hàng đợi **đầy** → tạo thêm thread cho tới `max`.
4. Đủ `max` và hàng đợi đầy → gọi **rejection policy**.

Nộp 7 task chậm (300 ms) vào pool trên:

```text
task 1 -> threads=1, queued=0
task 2 -> threads=2, queued=0
task 3 -> threads=2, queued=1
task 4 -> threads=2, queued=2
task 5 -> threads=3, queued=2
task 6 -> threads=4, queued=2
task 7 -> rejected
```

Phần đặt tên thread và bắt exception cho task nộp bằng `execute`:

```java
static ThreadFactory named(String prefix) {
    AtomicInteger n = new AtomicInteger();
    return r -> {
        Thread t = new Thread(r, prefix + "-" + n.incrementAndGet());
        t.setUncaughtExceptionHandler((th, ex) ->
                System.out.println("uncaught in " + th.getName() + ": " + ex.getMessage()));
        return t;
    };
}
```

:::pitfall[`ThreadPoolExecutor` chỉ tạo thêm thread vượt `core` khi hàng đợi đã đầy]{level=senior}
Nhiều người nghĩ pool "tăng dần từ core lên max khi bận". Thực tế pool chỉ vượt `corePoolSize` khi `queue.offer()` thất bại, tức hàng đợi **đầy**. Với hàng đợi không giới hạn (`LinkedBlockingQueue()` mặc định có sức chứa `Integer.MAX_VALUE`), hàng đợi không bao giờ đầy, nên `maximumPoolSize` **không bao giờ có tác dụng** và rejection policy **không bao giờ chạy**.

Đó chính là cấu hình của `Executors.newFixedThreadPool(n)` và `newSingleThreadExecutor()`. Khi task đến nhanh hơn tốc độ xử lý, hàng đợi phình to trong im lặng: thử nộp 200.000 task giữ 1 KB mỗi cái vào `newFixedThreadPool(2)`, heap tăng lên ~226 MB, không một lỗi nào, không có back-pressure, độ trễ của task mới tăng vô hạn, cuối cùng là `OutOfMemoryError`. `newCachedThreadPool()` hỏng theo chiều ngược lại: hàng đợi `SynchronousQueue` không chứa gì và `max = Integer.MAX_VALUE`, nên tải đột biến tạo ra hàng nghìn thread. Ở production: tự tạo `ThreadPoolExecutor` với hàng đợi có giới hạn, rejection policy chọn có chủ đích, và đặt tên thread.
:::

### Rejection policy

| Policy | Khi pool và hàng đợi đầy | Dùng khi |
| --- | --- | --- |
| `AbortPolicy` (mặc định) | Ném `RejectedExecutionException` cho người nộp | Muốn báo lỗi rõ ràng: trả 503/429, ghi lại để retry |
| `CallerRunsPolicy` | Thread **nộp task** tự chạy task đó | Muốn back-pressure tự nhiên: người nộp bị chậm lại nên nộp ít đi |
| `DiscardPolicy` | Lặng lẽ bỏ task mới | Hầu như không nên; mất việc mà không ai biết |
| `DiscardOldestPolicy` | Bỏ task cũ nhất trong hàng đợi, nộp lại task mới | Dữ liệu chỉ cần bản mới nhất (vd. cập nhật vị trí, giá) |

:::tradeoff[Hàng đợi có giới hạn và cách chọn rejection policy]{level=senior}
Hàng đợi không giới hạn trông "an toàn" vì không bao giờ từ chối task, nhưng nó chỉ dời lỗi sang chỗ khác: độ trễ tăng vô hạn rồi OOM, và khi pod chết thì mọi task trong hàng đợi (chỉ nằm trong RAM) mất hết. Hàng đợi có giới hạn buộc ta phải trả lời câu hỏi "khi quá tải thì làm gì":

- **Abort**: fail fast, caller nhận lỗi và tự quyết (trả 503, đẩy vào message queue bền vững để xử lý sau). Rõ ràng nhất, dễ quan sát qua metric.
- **CallerRuns**: tạo back-pressure miễn phí, nhưng thread nộp có thể là thread xử lý request HTTP hay thread event loop (Netty, Kafka consumer); bắt nó chạy một task nặng sẽ làm nghẽn thứ quan trọng hơn.
- **Discard/DiscardOldest**: chỉ khi mất dữ liệu là chấp nhận được và có metric đếm số task bị bỏ.

Kích thước hàng đợi nên tính từ độ trễ chấp nhận được: hàng đợi 1.000 task, mỗi task 50 ms, 10 thread thì task cuối chờ ~5 s. Nếu SLA là 1 s thì hàng đợi đó quá dài.
:::

:::pitfall[Exception trong task nộp bằng `submit()` bị nuốt cho tới khi gọi `get()`]{level=mid}
Với `execute(runnable)`, exception thoát khỏi task sẽ giết thread worker (pool tạo thread khác thay) và đi tới `UncaughtExceptionHandler`, mặc định in stack trace ra stderr. Với `submit(...)`, exception bị **bắt và cất vào `Future`**: không log, không handler nào được gọi. Nếu không ai gọi `future.get()` (rất hay gặp với task kiểu "bắn và quên" nhưng lỡ dùng `submit`), lỗi biến mất hoàn toàn.

Cách xử lý: task "bắn và quên" thì dùng `execute` hoặc tự `try/catch` + log bên trong task; nếu dùng `submit`/`CompletableFuture` thì phải có chỗ `get()`/`join()` hoặc `exceptionally`/`whenComplete` để xử lý lỗi. `@Async` của Spring trả `void` thì lỗi đi vào `AsyncUncaughtExceptionHandler`.
:::

### Chọn số thread cho pool

Không có con số đúng cho mọi trường hợp, nhưng có công thức để bắt đầu rồi đo lại:

- **CPU bound**: `số thread ≈ số core` (hoặc +1). Thêm nữa chỉ tăng context switch.
- **I/O bound**: `số thread ≈ số core × (1 + thời gian chờ / thời gian tính)`. Ví dụ 8 core, mỗi task chờ DB 90 ms và tính 10 ms: `8 × (1 + 9) = 80`.
- **Định luật Little**: `số việc đồng thời = throughput × độ trễ`. Muốn 400 request/s, mỗi request mất 0,25 s thì cần khoảng 100 việc chạy đồng thời.
- **Giới hạn phía sau**: 200 thread cùng gọi DB nhưng pool connection (HikariCP) chỉ có 20 thì 180 thread ngồi chờ connection. Số thread hữu ích bị chặn bởi tài nguyên hẹp nhất phía sau (xem [ORM và JPA](/posts/orm-va-jpa) về connection pool).

Tách pool theo loại việc (**bulkhead**): một pool cho gọi payment, một pool cho gửi email. Khi payment chậm, nó chỉ làm cạn pool của nó, không kéo email và các request khác chết theo. `@Scheduled` của Spring mặc định chỉ có một thread, xem bài [Cron job](/posts/cron-job).

### Tắt pool đúng cách

Thread trong pool là **non-daemon**, nên quên tắt pool thì JVM không thoát được (main đã xong nhưng process vẫn sống). Khi app dừng, cần cho task đang chạy cơ hội hoàn thành, nhưng không chờ vô hạn:

```java
static void shutdownGracefully(ExecutorService pool) {
    pool.shutdown();                                   // ngừng nhận task mới, task cũ vẫn chạy hết
    try {
        if (!pool.awaitTermination(30, TimeUnit.SECONDS)) {
            List<Runnable> neverRan = pool.shutdownNow(); // interrupt task đang chạy, trả lại task chưa chạy
            log.warn("{} tasks dropped on shutdown", neverRan.size());
            if (!pool.awaitTermination(10, TimeUnit.SECONDS)) {
                log.error("pool did not terminate");
            }
        }
    } catch (InterruptedException e) {
        pool.shutdownNow();
        Thread.currentThread().interrupt();
    }
}
```

- `shutdown()`: không nhận task mới (nộp thêm sẽ bị reject), task trong hàng đợi vẫn được chạy.
- `shutdownNow()`: interrupt các thread đang chạy và trả về danh sách task chưa chạy. Task chỉ dừng thật nếu tôn trọng interrupt (mục 4).
- Trong Spring, executor là bean (`ThreadPoolTaskExecutor`) nên được tắt cùng context; bật `spring.task.execution.shutdown.await-termination=true` và đặt `await-termination-period` để task đang chạy có thời gian hoàn tất khi deploy.

:::til[`ExecutorService` dùng được với try-with-resources từ Java 19]{level=mid}
Từ Java 19, `ExecutorService` kế thừa `AutoCloseable`. Method `close()` mặc định gọi `shutdown()`, chờ mọi task hoàn thành (không có timeout), và nếu thread đang chờ bị interrupt thì gọi `shutdownNow()`. Vì vậy với các tác vụ ngắn trong một method, có thể viết:

`try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) { ... }`

Khi ra khỏi khối, mọi task đã xong, không lo quên tắt pool. Với pool sống suốt vòng đời app thì vẫn cần chiến lược tắt có timeout như `shutdown` + `awaitTermination` + `shutdownNow`.
:::

## 9. Virtual thread (Java 21)

Thread truyền thống (**platform thread**) là một lớp vỏ mỏng quanh **OS thread**: tốn ~1 MB stack, tạo chậm, và OS chỉ chịu được vài nghìn cái. Với kiểu "mỗi request một thread", khi thread ngồi chờ DB 100 ms thì OS thread đó bị giữ chỗ không làm gì. Đó là lý do người ta phải chuyển sang code reactive (WebFlux) để phục vụ nhiều kết nối, với cái giá là code khó đọc, khó debug.

**Virtual thread** (JEP 444, chính thức từ Java 21) là thread do **JVM** quản lý, rất nhẹ (stack nằm trên heap, chỉ vài trăm byte tới vài KB lúc đầu). JVM chạy chúng trên một nhóm nhỏ **carrier thread** (một `ForkJoinPool`, mặc định bằng số core). Khi virtual thread gọi một thao tác chặn (sleep, socket, `BlockingQueue`, `ReentrantLock`), JVM **tháo** (unmount) nó khỏi carrier, cất stack lên heap, và cho carrier chạy virtual thread khác. Khi I/O xong, nó được gắn lại vào một carrier nào đó và chạy tiếp. Code vẫn viết kiểu tuần tự, chặn bình thường.

```java
import java.time.Duration;
import java.util.concurrent.*;
import java.util.stream.IntStream;

public class VirtualThreads {
    static int callRemote(int i) {
        try { Thread.sleep(Duration.ofSeconds(1)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return i;
    }

    static long run(ExecutorService executor, int tasks) throws Exception {
        long start = System.nanoTime();
        try (executor) {
            var futures = IntStream.range(0, tasks).mapToObj(i -> executor.submit(() -> callRemote(i))).toList();
            for (var f : futures) f.get();
        }
        return Duration.ofNanos(System.nanoTime() - start).toMillis();
    }

    public static void main(String[] args) throws Exception {
        int tasks = 10_000;
        System.out.println("platform pool(200): " + run(Executors.newFixedThreadPool(200), tasks) + " ms");
        System.out.println("virtual per task : " + run(Executors.newVirtualThreadPerTaskExecutor(), tasks) + " ms");
    }
}
// platform pool(200): 50210 ms
// virtual per task : 1050 ms
```

10.000 việc chờ I/O 1 giây: pool 200 platform thread cần 50 lượt (50 s); 10.000 virtual thread chạy cùng lúc, xong trong ~1 s. Tạo virtual thread: `Thread.ofVirtual().start(r)`, `Thread.startVirtualThread(r)`, hoặc `Executors.newVirtualThreadPerTaskExecutor()`. Trong Spring Boot 3.2+: `spring.threads.virtual.enabled=true` để Tomcat và `@Async` dùng virtual thread.

Virtual thread **không** làm code chạy nhanh hơn. Nó tăng **throughput** cho việc chờ I/O nhiều, không giảm **latency** của từng việc, và không giúp gì cho việc CPU bound (vẫn chỉ có số core đó).

:::tradeoff[Pool platform thread vs virtual thread]{level=senior}
- **Pool platform thread**: số thread có hạn (vài chục tới vài trăm), pool vừa là chỗ tái sử dụng thread vừa là **giới hạn đồng thời** tự nhiên. Hợp cho việc **CPU bound** (đặt bằng số core), cho code dùng nhiều `synchronized` quanh I/O trên Java 21–23, hoặc code native/JNI.
- **Virtual thread**: mỗi task một thread, tạo hàng triệu cái được. Hợp cho việc **I/O bound với độ đồng thời cao** (server gọi DB/HTTP, fan-out gọi nhiều service), giữ được code chặn dễ đọc thay vì reactive.

Những điều phải đổi tư duy khi dùng virtual thread:
- **Đừng pool virtual thread.** Chúng rẻ, tạo mới cho mỗi task. Một pool virtual thread cố định số lượng là mất hết lợi ích.
- **Giới hạn đồng thời bằng `Semaphore`**, không phải bằng kích thước pool. Không có pool chặn lại, 10.000 virtual thread sẽ cùng lao vào DB có 20 connection, hoặc vượt rate limit của API bên ngoài.
- **Hạn chế `ThreadLocal` nặng**: một triệu thread mỗi cái một bản cache là một triệu bản. `ScopedValue` (chính thức ở Java 25) là lựa chọn thay thế cho việc truyền ngữ cảnh.
:::

### Pinning

Virtual thread bị **ghim** (pinned) vào carrier, tức không tháo ra được khi chặn, trong hai trường hợp: đang chạy trong khối `synchronized` (Java 21–23), hoặc đang ở trong một frame native/JNI. Khi bị ghim, mỗi thao tác chặn giữ chặt một carrier, mà số carrier chỉ bằng số core:

```java
static void blockingCallInsideSynchronized() {
    Object perTaskMonitor = new Object();
    synchronized (perTaskMonitor) {          // Java 21-23: virtual thread bị ghim vào carrier
        try { Thread.sleep(Duration.ofMillis(100)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}

static void blockingCallInsideReentrantLock() {
    ReentrantLock lock = new ReentrantLock();
    lock.lock();
    try {
        try { Thread.sleep(Duration.ofMillis(100)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    } finally {
        lock.unlock();
    }
}
// 1.000 virtual thread, máy 10 core, JDK 21:
// synchronized  : 10394 ms   (chỉ 10 cái chạy cùng lúc: 100 lượt x 100 ms)
// ReentrantLock : 108 ms
```

Mỗi task dùng monitor **riêng**, không ai tranh chấp, vậy mà bản `synchronized` chậm gần 100 lần: chỉ vì 10 carrier bị ghim. Trên JDK 21–23, chạy với `-Djdk.tracePinnedThreads=short` để JVM in ra chỗ bị ghim (`reason:MONITOR`, kèm dòng code), hoặc bật sự kiện JFR `jdk.VirtualThreadPinned`. Cách sửa: thay `synchronized` bao quanh I/O bằng `ReentrantLock`, hoặc nâng JDK.

:::til[Java 24 gỡ bỏ pinning với `synchronized` (JEP 491)]{level=senior}
Ở Java 21–23, virtual thread chặn bên trong khối `synchronized` bị ghim vào carrier thread; nhiều thư viện (JDBC driver, HTTP client, connection pool) dùng `synchronized` nên app bật virtual thread có thể nghẽn khi chỉ còn vài carrier. Từ **Java 24** (JEP 491), virtual thread có thể nhả carrier khi chặn hoặc `wait()` bên trong `synchronized`, nên lời khuyên "đổi hết `synchronized` sang `ReentrantLock`" không còn cần thiết. Pinning vẫn xảy ra khi đi qua code native/JNI (và vài trường hợp hiếm như class initializer). Vì vậy nếu dùng virtual thread nghiêm túc ở production, nên chạy trên LTS **Java 25** thay vì 21. Cờ `jdk.tracePinnedThreads` cũng đã bị bỏ ở 24; dùng JFR `jdk.VirtualThreadPinned`.
:::

## 10. ThreadLocal và rò rỉ trong thread pool

`ThreadLocal<T>` cho mỗi thread một bản giá trị riêng. Framework dùng nó rất nhiều: `SecurityContextHolder` (user đang đăng nhập), `TransactionSynchronizationManager` (transaction hiện tại), MDC của logging (trace id). Vấn đề: trong pool, thread **không chết** sau khi xong task, nên giá trị cũ vẫn còn khi task kế tiếp chạy trên đúng thread đó.

```java
import java.util.concurrent.*;

public class ThreadLocalLeak {
    static final ThreadLocal<String> CURRENT_USER = new ThreadLocal<>();

    static void handle(String user) {
        if (user != null) CURRENT_USER.set(user);       // request ẩn danh thì không set
        System.out.println("request by " + user + " -> audit as " + CURRENT_USER.get());
    }

    static void handleSafely(String user) {
        try {
            if (user != null) CURRENT_USER.set(user);
            System.out.println("request by " + user + " -> audit as " + CURRENT_USER.get());
        } finally {
            CURRENT_USER.remove();
        }
    }

    public static void main(String[] args) throws Exception {
        try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
            pool.submit(() -> handle("alice")).get();
            pool.submit(() -> handle(null)).get();      // thread cũ vẫn mang "alice"
            System.out.println("--- with remove() ---");
            pool.submit(() -> handleSafely("bob")).get();
            pool.submit(() -> handleSafely(null)).get();
        }
    }
}
// request by alice -> audit as alice
// request by null -> audit as alice      <- request ẩn danh bị ghi là alice
// --- with remove() ---
// request by bob -> audit as bob
// request by null -> audit as null
```

:::pitfall[`ThreadLocal` không `remove()` trong thread pool làm rò dữ liệu giữa các request]{level=senior}
Thread trong pool được tái sử dụng cho task khác, nên giá trị `ThreadLocal` đã `set` mà không `remove` sẽ "sống sót" sang task kế tiếp. Hậu quả có hai loại:
- **Sai dữ liệu/bảo mật**: request sau đọc được user, tenant hay trace id của request trước (một request ẩn danh bị ghi audit dưới tên người khác).
- **Rò bộ nhớ**: `ThreadLocalMap` giữ key dạng weak reference nhưng **value là strong reference**; thread pool sống suốt đời app nên value (có khi là cả một cache lớn) không bao giờ được thu hồi. Trong app server cũ, value giữ tham chiếu tới classloader của webapp, redeploy nhiều lần là hết Metaspace.

Quy tắc: `set` ở đâu thì `remove()` trong `finally` ngay tại đó. Với MDC/SecurityContext khi đẩy việc sang executor khác, dùng `TaskDecorator` của Spring để copy ngữ cảnh vào và dọn sạch sau khi task xong. Thread mới **không** tự thừa hưởng ThreadLocal của thread tạo ra nó.
:::

## Bài tập

### Bài 1: Đoán output và trạng thái

Đề (diễn đạt lại): cho một đoạn code tạo thread, gọi `run()`, rồi `start()`, rồi `start()` lần nữa sau `join()`; in tên thread trong task và trạng thái thread ở từng bước. Đoán output.

Lời giải: chính là demo `StartVsRun` ở mục 2. `run()` in `main`; `start()` in `worker-1`; `start()` lần hai ném `IllegalThreadStateException` vì thread đã `TERMINATED` và một `Thread` chỉ start được một lần. Nếu in trạng thái: trước `start()` là `NEW`, sau `join()` là `TERMINATED`; còn ngay sau `start()` thì **không đoán chắc được** (xem pitfall ở mục 3).

### Bài 2: Bán hàng giới hạn số lượng

Đề: flash sale có 100 sản phẩm, 10.000 request mua cùng lúc trên 16 thread. Viết `buy()` trả `true` nếu mua được. Không được bán quá 100.

Lỗi hay gặp: dùng `AtomicInteger` nhưng tách `get()` và `decrementAndGet()`. Từng bước atomic, cả cụm check-then-act thì không:

```java
boolean buy() {                       // SAI
    if (left.get() > 0) {
        sleepQuietly();               // giả lập chút xử lý giữa check và act
        left.decrementAndGet();
        return true;
    }
    return false;
}
```

Hai lời giải đúng:

```java
// Lock-free: vòng CAS
boolean buy() {
    while (true) {
        int current = left.get();
        if (current == 0) return false;
        if (left.compareAndSet(current, current - 1)) return true;
    }
}

// Khoá: đơn giản, dễ mở rộng khi cần đổi nhiều field cùng lúc
synchronized boolean buy() {
    if (left == 0) return false;
    left--;
    return true;
}
```

Kết quả chạy thử (dùng `CountDownLatch` làm "phát súng" để mọi thread bắt đầu cùng lúc):

```text
naive  sold=114 left=-14
cas    sold=100 left=0
locked sold=100
```

Ghi chú senior: khi app chạy nhiều instance, tồn kho phải được trừ ở **database** (`UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0` rồi kiểm tra số dòng bị ảnh hưởng) hoặc Redis `DECR`; lock trong JVM chỉ bảo vệ được trong một process.

### Bài 3: Chuyển tiền không deadlock

Đề: 5 tài khoản, mỗi tài khoản 1.000. Chạy 100.000 lệnh chuyển ngẫu nhiên trên 8 thread. Yêu cầu: không deadlock, tổng tiền luôn là 5.000. Viết hai phiên bản: lock ordering và `tryLock`.

```java
import java.util.concurrent.*;
import java.util.concurrent.locks.ReentrantLock;

public class Transfer {
    static final class Account {
        final long id;
        long balance;
        final ReentrantLock lock = new ReentrantLock();
        Account(long id, long balance) { this.id = id; this.balance = balance; }
    }

    // transferOrdered và transferTryLock: như ở mục 7

    public static void main(String[] args) throws Exception {
        run(false);
        run(true);
    }

    static void run(boolean useTryLock) throws Exception {
        Account[] accounts = new Account[5];
        for (int i = 0; i < accounts.length; i++) accounts[i] = new Account(i, 1_000);

        try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
            for (int i = 0; i < 100_000; i++) {
                pool.submit(() -> {
                    var rnd = ThreadLocalRandom.current();
                    Account a = accounts[rnd.nextInt(accounts.length)];
                    Account b = accounts[rnd.nextInt(accounts.length)];
                    if (a == b) return null;
                    if (useTryLock) transferTryLock(a, b, rnd.nextInt(1, 50));
                    else transferOrdered(a, b, rnd.nextInt(1, 50));
                    return null;
                });
            }
        }
        long total = 0;
        for (Account a : accounts) total += a.balance;
        System.out.println((useTryLock ? "tryLock" : "ordered") + " total = " + total + " (expected 5000)");
    }
}
// ordered total = 5000 (expected 5000)
// tryLock total = 5000 (expected 5000)
```

Ba điểm cần để ý: lambda dùng `Callable` (có `return null`) để được phép ném `InterruptedException` của `tryLock`; đọc `balance` sau khi pool đã đóng là an toàn nhờ happens-before của `close()`/`awaitTermination`; và **không** trộn hai phiên bản trên cùng tài khoản trong một lần chạy (xem pitfall về `synchronized` và `ReentrantLock` ở mục 5). Muốn tự thấy deadlock, đổi `transferOrdered` thành khoá `from` rồi `to` (không sắp thứ tự): chương trình sẽ treo và `jstack` báo "Found one Java-level deadlock".

### Bài 4: Lấy giá song song có giới hạn và hạn chót

Đề: có 100 mã sản phẩm và một hàm `fetchPrice(id)` gọi API nhà cung cấp, mất 100–300 ms, thỉnh thoảng lỗi, rất hiếm khi treo. Nhà cung cấp chỉ cho tối đa 10 request đồng thời. Lấy giá cho cả 100 mã, cả lô phải xong trong 4 giây; trả về danh sách thành công và danh sách lỗi (kèm lý do).

```java
record Result(Map<Integer, Long> prices, Map<Integer, String> failures) {}

static Result fetchAll(List<Integer> ids, int maxConcurrent, long timeoutMs) throws InterruptedException {
    Semaphore permits = new Semaphore(maxConcurrent);
    List<Callable<Long>> tasks = ids.stream().<Callable<Long>>map(id -> () -> {
        permits.acquire();
        try {
            return fetchPrice(id);
        } finally {
            permits.release();
        }
    }).toList();

    Map<Integer, Long> prices = new TreeMap<>();
    Map<Integer, String> failures = new TreeMap<>();
    try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
        // invokeAll có timeout: hết giờ thì cancel(true) các task chưa xong
        List<Future<Long>> futures = executor.invokeAll(tasks, timeoutMs, TimeUnit.MILLISECONDS);
        for (int i = 0; i < ids.size(); i++) {
            Future<Long> f = futures.get(i);
            switch (f.state()) {                                          // Java 19+
                case SUCCESS -> prices.put(ids.get(i), f.resultNow());
                case FAILED -> failures.put(ids.get(i), f.exceptionNow().getMessage());
                case CANCELLED -> failures.put(ids.get(i), "timeout");
                case RUNNING -> throw new AssertionError("invokeAll returns only finished futures");
            }
        }
    }
    return new Result(prices, failures);
}
// ok=94 failed=6 maxInFlight=10 took=4006 ms
// {17=supplier error for 17, 34=supplier error for 34, 42=timeout, 51=..., 68=..., 85=...}
```

Giải thích: virtual thread cho mỗi request, `Semaphore(10)` là giới hạn đồng thời thật sự (đo được tối đa 10 request cùng lúc). `invokeAll` với timeout trả về khi mọi task xong hoặc hết hạn, task chưa xong bị `cancel(true)` nên thread của nó bị interrupt và thoát khỏi `sleep`. `Future.state()`, `resultNow()`, `exceptionNow()` (Java 19) giúp phân loại kết quả không cần try/catch. Một lỗi không làm hỏng cả lô. Nếu dùng platform thread thay vì virtual thread, chỉ cần đổi sang `Executors.newFixedThreadPool(10)` và bỏ semaphore, vì kích thước pool lúc đó chính là giới hạn.

### Bài 5: Tính kích thước pool

Đề: service chạy trên máy 8 core. (a) Job resize ảnh, thuần CPU. (b) Mỗi request gọi DB mất 40 ms và xử lý 10 ms CPU; HikariCP có 30 connection. Chọn số thread.

Lời giải:
- (a) CPU bound: 8 thread (hoặc 9). Nhiều hơn chỉ thêm context switch.
- (b) Theo công thức: `8 × (1 + 40/10) = 40` thread. Nhưng chỉ có 30 connection, nên thread thứ 31 trở đi chỉ ngồi chờ connection; đặt khoảng 30 thread cho phần gọi DB, hàng đợi có giới hạn, và đo lại dưới tải thật (CPU, thời gian chờ connection trong metric của Hikari, p99 latency). Muốn nhiều hơn thì phải tăng connection pool, nhưng nó cũng có giới hạn phía DB.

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

:::interview[Race condition là gì? `count++` trên biến dùng chung sửa thế nào?]{level=mid}
Kết quả phụ thuộc thứ tự xen kẽ của các thread. `count++` là đọc-cộng-ghi, hai thread cùng đọc một giá trị sẽ mất một lượt cộng. Sửa bằng `AtomicInteger.incrementAndGet()` (CAS), `LongAdder` (nhiều thread cùng ghi, ví dụ metrics), hoặc `synchronized`/lock khi cần bảo vệ nhiều biến hay cả chuỗi check-then-act. `volatile` không sửa được.
:::

:::interview[`volatile` bảo đảm gì và không bảo đảm gì?]{level=mid}
Bảo đảm **visibility** (ghi xong thì thread khác đọc thấy) và **ordering** (không bị sắp xếp lại qua phép truy cập volatile; ghi volatile happens-before đọc sau đó). Không bảo đảm **atomicity** cho thao tác nhiều bước. Dùng cho cờ dừng, công bố reference tới object bất biến, double-checked locking.
:::

:::interview[Xử lý `InterruptedException` thế nào cho đúng?]{level=mid}
Hoặc ném tiếp (`throws InterruptedException`), hoặc nếu không ném được thì gọi `Thread.currentThread().interrupt()` để bật lại cờ (vì method chặn đã xoá cờ khi ném) rồi dừng việc đang làm. Không bao giờ nuốt lỗi bằng `catch` rỗng hoặc chỉ log, vì như vậy `shutdownNow()`, `Future.cancel(true)` không dừng được task.
:::

:::interview[`execute()` và `submit()` của `ExecutorService` khác nhau thế nào khi task ném exception?]{level=mid}
`execute(Runnable)` không trả gì; exception làm thread worker chết, đi tới `UncaughtExceptionHandler` (mặc định in ra stderr) và pool tạo thread thay thế. `submit(...)` trả `Future`; exception bị cất vào Future và chỉ lộ ra khi gọi `get()` (dưới dạng `ExecutionException`). Không ai gọi `get()` thì lỗi mất hẳn.
:::

:::interview[Bạn chọn số thread cho một thread pool như thế nào?]{level=mid}
CPU bound: xấp xỉ số core. I/O bound: số core × (1 + thời gian chờ / thời gian tính), hoặc dùng định luật Little (đồng thời = throughput × độ trễ). Sau đó chặn bởi tài nguyên phía sau (connection pool DB, rate limit của API) và đo lại dưới tải thật. Tách pool theo loại việc (bulkhead) để một phụ thuộc chậm không kéo cả app.
:::

### Senior

:::interview[Vì sao không nên dùng `Executors.newFixedThreadPool` hay `newCachedThreadPool` ở production?]{level=senior}
`newFixedThreadPool` và `newSingleThreadExecutor` dùng `LinkedBlockingQueue` không giới hạn: quá tải thì hàng đợi phình to tới OOM, không có back-pressure, `maximumPoolSize` và rejection policy không bao giờ có tác dụng (pool chỉ vượt core khi hàng đợi đầy). `newCachedThreadPool` có max là `Integer.MAX_VALUE` nên tải đột biến sinh hàng nghìn thread. Nên tự tạo `ThreadPoolExecutor` với hàng đợi có giới hạn, rejection policy có chủ đích (Abort để fail fast, CallerRuns để back-pressure), ThreadFactory đặt tên, và có metric cho kích thước hàng đợi và số task bị từ chối.
:::

:::interview[Deadlock là gì, phát hiện và phòng tránh thế nào?]{level=senior}
Các thread giữ lock và chờ lock của nhau theo vòng tròn. Cần đủ bốn điều kiện Coffman: loại trừ lẫn nhau, giữ và chờ, không cưỡng đoạt, chờ vòng tròn. Phát hiện: `jstack`/`jcmd Thread.print` (tự in "Found one Java-level deadlock"), `ThreadMXBean.findDeadlockedThreads()`, dấu hiệu CPU thấp mà request treo. Phòng tránh: khoá theo thứ tự toàn cục, `tryLock` có timeout + backoff, giữ lock ngắn và không gọi I/O/callback lạ khi đang giữ lock, hạn chế cần nhiều lock cùng lúc.
:::

:::interview[Virtual thread giúp gì, không giúp gì, và có những bẫy nào?]{level=senior}
Giúp tăng throughput cho việc I/O bound với độ đồng thời cao mà vẫn viết code chặn tuần tự: JVM tháo virtual thread khỏi carrier khi chặn. Không giúp việc CPU bound, không giảm latency từng request. Bẫy: pinning khi chặn trong `synchronized` (Java 21–23, đã gỡ ở 24 qua JEP 491) hoặc native code; không được pool virtual thread, phải giới hạn đồng thời bằng `Semaphore` để không đè sập DB/API phía sau; `ThreadLocal` nặng nhân lên theo số thread, nên cân nhắc `ScopedValue`.
:::

:::interview[`ThreadLocal` gây rò rỉ trong thread pool như thế nào?]{level=senior}
Thread trong pool được tái sử dụng nên giá trị đã `set` mà không `remove` sẽ sang task kế tiếp: sai dữ liệu (request sau thấy user/tenant của request trước) và rò bộ nhớ (value là strong reference trong `ThreadLocalMap` của thread sống mãi; ở app server còn giữ classloader). Luôn `remove()` trong `finally`; khi chuyển ngữ cảnh (MDC, SecurityContext) sang executor khác thì dùng `TaskDecorator` copy vào và dọn sau.
:::

:::interview[Happens-before là gì? Kể vài quan hệ happens-before quan trọng.]{level=senior}
Là quy tắc của Java Memory Model: nếu A happens-before B thì mọi thứ A ghi đều thấy được ở B và không bị sắp xếp lại qua nhau. Không có quan hệ này thì thread khác có thể thấy giá trị cũ, thậm chí object khởi tạo dở. Các quan hệ chính: thứ tự lệnh trong một thread; unlock monitor → lock sau trên cùng monitor; ghi volatile → đọc sau đó; `Thread.start()` → code trong thread; code trong thread → `join()` trả về; nộp task vào executor → task chạy; task xong → `Future.get()` trả về; và tính bắc cầu.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| thread | /θrɛd/ | luồng thực thi | "Each incoming request is handled by a thread from Tomcat's pool." |
| concurrency | /kənˈkʌrənsi/ | tính đồng thời | "Concurrency is about structure; parallelism is about execution." |
| parallelism | /ˈpærəlɛlɪzəm/ | tính song song | "On a two-core machine, parallelism is capped at two." |
| race condition | /reɪs kənˈdɪʃən/ | tranh chấp dữ liệu | "The lost updates were caused by a race condition on a shared counter." |
| atomic | /əˈtɒmɪk/ | nguyên tử, không chia cắt | "`count++` isn't atomic; it's a read, an add and a write." |
| visibility | /ˌvɪzəˈbɪləti/ | khả năng nhìn thấy thay đổi | "Without `volatile`, there's no visibility guarantee between threads." |
| happens-before | /ˈhæpənz bɪˈfɔːr/ | quan hệ xảy ra trước | "Unlocking a monitor happens-before every subsequent lock on it." |
| deadlock | /ˈdɛdlɒk/ | khoá chết | "Two threads acquired the same locks in opposite order and deadlocked." |
| livelock | /ˈlaɪvlɒk/ | các thread liên tục nhường nhau mà không tiến triển | "We added random backoff to the retry loop to avoid livelock." |
| contention | /kənˈtɛnʃən/ | tranh chấp tài nguyên | "Lock contention went up as soon as we added more threads." |
| thread dump | /θrɛd dʌmp/ | ảnh chụp trạng thái mọi thread | "I'd take two or three thread dumps a few seconds apart." |
| interrupt | /ˌɪntəˈrʌpt/ | ngắt, yêu cầu dừng | "Interruption is cooperative; the task has to check the flag." |
| graceful shutdown | /ˈɡreɪsfəl ˈʃʌtdaʊn/ | tắt êm, cho việc đang làm hoàn tất | "On SIGTERM we drain the executor with a graceful shutdown." |
| back-pressure | /bæk ˈprɛʃər/ | áp lực ngược, làm chậm bên gửi | "`CallerRunsPolicy` gives you back-pressure for free." |
| bounded queue | /ˈbaʊndɪd kjuː/ | hàng đợi có giới hạn | "A bounded queue turns overload into a visible rejection instead of an OOM." |
| reject | /rɪˈdʒɛkt/ | từ chối | "When the queue is full, the executor rejects the task." |
| pinning | /ˈpɪnɪŋ/ | bị ghim (virtual thread không nhả carrier) | "Blocking inside `synchronized` caused pinning on Java 21." |
| carrier thread | /ˈkæriər θrɛd/ | thread nền chở virtual thread | "Virtual threads are mounted on a small pool of carrier threads." |
| throughput | /ˈθruːpʊt/ | lưu lượng xử lý | "Virtual threads raise throughput, not per-request latency." |
| leak | /liːk/ | rò rỉ | "Forgetting `remove()` on a ThreadLocal leaks data across requests." |

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
