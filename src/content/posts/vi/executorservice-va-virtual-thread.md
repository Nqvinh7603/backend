---
title: "ExecutorService, thread pool và virtual thread trong Java"
description: "Vì sao service chết vì hàng đợi phình hay treo khi tắt; cách chọn hàng đợi, rejection policy và số thread; virtual thread từ Java 21, pinning trước và sau JDK 24, rò rỉ ThreadLocal; cách duyệt code pool do AI viết."
date: 2026-11-17
area: concurrency
level: senior
kind: concept
series: backend-fundamentals
tags: [executorservice, thread-pool, rejection-policy, virtual-threads, threadlocal]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · **3. ExecutorService và virtual thread** · [4. CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
```mermaid
flowchart LR
  T["Task mới"] --> C["đủ core?"]
  C --> Q["hàng đợi còn chỗ?"]
  Q --> M["dưới max?"]
  M --> R["reject"]
```

- `ThreadPoolExecutor`: đủ `core` → vào hàng đợi → hàng đợi **đầy** mới tạo thêm tới `max` → rồi mới reject.
- `newFixedThreadPool` dùng hàng đợi không giới hạn: quá tải không bao giờ reject, chỉ OOM trong im lặng.
- Số thread bị chặn bởi tài nguyên hẹp nhất phía sau (connection DB), không chỉ bởi số core.
- Virtual thread tăng throughput cho việc chờ I/O, không giảm latency; đừng pool, giới hạn bằng `Semaphore`.
- Từ JDK 24, `synchronized` không còn ghim virtual thread; `ThreadLocal` vẫn phải `remove()` trong `finally`.

**Đọc tiếp nếu:** service của bạn có `@Async`, executor tự tạo, hay sắp bật `spring.threads.virtual.enabled=true`.
:::

::::sheet
### Vì sao cần thread pool
Tạo một OS thread cho mỗi việc vừa **tốn** (stack ~1 MB), vừa **không giới hạn**. **Thread pool** giữ sẵn vài thread và một hàng đợi task; `ExecutorService` là interface để nộp task và quản lý vòng đời.

- `execute(runnable)`: fire-and-forget, không chờ kết quả
- `submit(callable)`: lấy kết quả qua `Future`
- `invokeAll(tasks, 2, SECONDS)`: chờ tất cả, có hạn chót

### Thứ tự xử lý một task
Pool **chỉ vượt `core` khi hàng đợi đã đầy**. Hàng đợi không giới hạn thì `max` và rejection policy không bao giờ có tác dụng.

```mermaid
flowchart TD
  A["Nộp task"] --> B{"threads < core?"}
  B -->|có| C["Tạo thread mới"]
  B -->|không| D{"Hàng đợi còn chỗ?"}
  D -->|có| E["Vào hàng đợi"]
  D -->|không| F{"threads < max?"}
  F -->|có| G["Tạo thêm thread"]
  F -->|không| H["Rejection policy"]
```

### Cấu hình pool cho production
Tự khai báo `ThreadPoolExecutor` với **hàng đợi có giới hạn**, rejection policy có chủ đích, đặt tên thread. Tắt pool: `shutdown()` → `awaitTermination` có hạn → `shutdownNow()`.

| Quyết định | Gợi ý |
| --- | --- |
| Số thread CPU bound | ≈ số core |
| Số thread I/O bound | core × (1 + chờ/tính) |
| Quá tải: báo lỗi | `AbortPolicy`, trả 503 |
| Quá tải: back-pressure | `CallerRunsPolicy` |

### Virtual thread
Thread do JVM quản lý, rẻ tới mức tạo hàng triệu. Chặn chờ I/O thì JVM **tháo nó khỏi carrier**. Tăng **throughput** cho việc chờ I/O, không giảm latency.

| 10.000 việc chờ 1 giây | Thời gian |
| --- | --- |
| Pool 200 platform thread | 50.210 ms |
| Virtual thread mỗi task | 1.050 ms |
| 1.000 task `synchronized`, JDK 21 | 10.394 ms (pinning) |

### ThreadLocal trong pool
Thread trong pool không chết sau mỗi task, nên giá trị không `remove()` sang **task kế tiếp**. `set` ở đâu thì `remove()` trong `finally` ở đó.

```java
try {
  if (user != null) CURRENT_USER.set(user);
  audit(CURRENT_USER.get());
} finally {
  CURRENT_USER.remove();
}
```

### Ghi nhớ
- Đừng pool virtual thread; giới hạn bằng `Semaphore`.
- Tách pool theo loại việc (bulkhead).
- Java 24 gỡ pinning với `synchronized` (JEP 491).
- Số thread bị chặn bởi tài nguyên hẹp nhất phía sau.
### Điểm phỏng vấn
- Khi nào pool tạo thêm thread vượt core? → Chỉ khi hàng đợi đã đầy.
- Virtual thread có làm code nhanh hơn? → Không, chỉ tăng throughput cho việc chờ I/O.
- Chọn số thread thế nào? → Công thức khởi đầu, chặn theo DB, đo dưới tải.
### Lỗi thường gặp
- `newFixedThreadPool`: hàng đợi không giới hạn, quá tải là OOM im lặng.
- `submit()` không gọi `get()`: exception bị nuốt.
- Quên `ThreadLocal.remove()`: request ẩn danh bị ghi audit tên người khác.
::::

::::lab
**Nhiệm vụ:** Chạy 10.000 lần chuyển tiền cho MiniWallet (Phase 0, package `miniwallet.core.exec`), mỗi lần hỏi ngân hàng giả mất 100 ms: so fixed pool với virtual thread, rồi làm thread bị ghim.

**Tự viết:** `BankCheck`, `TransferBatch.run`, `ExecDemo` · **Được nhờ agent:** đo thời gian.

1. Tạo interface `BankCheck` với `boolean verify(String accountId)` và một bản giả gọi `Thread.sleep(100)`.
2. Viết `TransferBatch.run(ExecutorService pool, int n, boolean lockSender)`: submit n task, chờ mọi `Future`, trả số lần được duyệt.
3. Viết `ExecDemo <mode> <n>`: mở `ExecutorService` bằng try-with-resources, in wall time và `ThreadMXBean.getPeakThreadCount()`.
4. Chạy `fixed` (`newFixedThreadPool(200)`) và `virtual` (`newVirtualThreadPerTaskExecutor()`) với n = 10.000; tự tính trước con số 5 giây.

### Kết quả phải thấy
```text
fixed   10,000 transfers, approved 10,000, wall 5,214 ms, peak threads 206
virtual 10,000 transfers, approved 10,000, wall 156 ms, peak threads 17
```

### Thử phá
Bật `lockSender`: bọc `verify` trong `synchronized (sender)`, chạy trên JDK 21. Virtual thread ngủ trong monitor bị ghim vào carrier, máy 10 core chỉ gọi song song 10 lần: 1.000 lần mất `10,367 ms`, 10.000 lần mất `103,436 ms`, `-Djdk.tracePinnedThreads=short` in `reason:MONITOR`. Trên JDK 25 (JEP 491), 1.000 lần chỉ `128 ms`.

### Agent hỏi lại bạn
- Vì sao fixed pool 200 thread mất khoảng 5 giây? Tăng lên 10.000 thread thì sao?
- Trên Java 21, thay `synchronized` bằng gì để hết ghim?
- Ngân hàng chỉ chịu 50 kết nối: giới hạn virtual thread bằng gì?
::::

## 1. Vấn đề thật

Đợt khuyến mãi, service gửi email qua `Executors.newFixedThreadPool(10)`. SMTP chậm từ 50 ms lên 2 s, hàng đợi phình tới 200.000 task, heap tăng đều rồi pod chết vì `OutOfMemoryError`. Không một dòng log "rejected", mọi email trong hàng đợi mất theo pod.

## 2. Vì sao pool hỏng khi quá tải

**Ý chính:** pool là vài người làm cộng một hàng chờ; hàng chờ không giới hạn chỉ đổi quá tải thành độ trễ và bộ nhớ, tới khi cả process chết.

```mermaid
flowchart TD
  A["Nộp task"] --> B{"threads < core?"}
  B -->|có| C["Tạo thread mới"]
  B -->|không| D{"Hàng đợi còn chỗ?"}
  D -->|có| E["Vào hàng đợi"]
  D -->|không| F{"threads < max?"}
  F -->|có| G["Tạo thêm thread"]
  F -->|không| H["Rejection policy"]
```

Pool chỉ vượt `core` khi hàng đợi **đầy**; hàng đợi không bao giờ đầy thì `max` và rejection policy vô dụng. Channel có buffer trong Go, worker pool của Node.js, connection pool của database đều gặp cùng câu hỏi "đầy thì sao".

| Lỗi | Triệu chứng ngoài đời | Gốc rễ |
| --- | --- | --- |
| Hàng đợi không giới hạn | latency tăng dần, heap tăng, rồi OOM | quá tải không được báo ra ngoài |
| Quá nhiều thread | 200 thread chờ 20 connection DB | số thread vượt tài nguyên phía sau |
| Quên tắt pool | deploy xong app không thoát, bị kill giữa chừng | thread trong pool là non-daemon |
| `ThreadLocal` không dọn | request ẩn danh bị ghi audit tên người khác | thread được dùng lại cho task kế tiếp |
| Virtual thread bị ghim (pinned) | bật virtual thread mà throughput giảm | chặn khi không tháo được khỏi carrier |

## 3. Mô hình tư duy

**Ý chính:** mỗi executor phải trả lời ba câu: bao nhiêu việc chạy cùng lúc, bao nhiêu việc được chờ, và đầy thì làm gì.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `ThreadPoolExecutor` tự khai báo, hàng đợi có giới hạn | việc CPU bound, cần bulkhead (mỗi loại việc một pool) | cần hàng chục nghìn việc chờ I/O cùng lúc |
| Virtual thread mỗi task + `Semaphore` | gọi DB, HTTP, fan-out, code chặn tuần tự | việc thuần CPU, hoặc còn chạy JDK 21–23 với nhiều `synchronized` quanh I/O |
| `AbortPolicy` | báo quá tải rõ ràng: trả 503/429 | mất task là không chấp nhận được và không có chỗ lưu lại |
| `CallerRunsPolicy` | muốn back-pressure: người nộp tự chậm lại | thread nộp là event loop (Netty, Kafka consumer) |
| `newFixedThreadPool`, `newCachedThreadPool` | demo, test | production |

Số thread khởi đầu: CPU bound ≈ số core; I/O bound ≈ core × (1 + chờ/tính); rồi chặn bởi tài nguyên hẹp nhất và đo dưới tải thật.

## 4. Trong Java

**Ý chính:** khai báo pool tường minh, giới hạn virtual thread bằng `Semaphore`, dọn `ThreadLocal` ở đúng chỗ đã gán.

```java
// Pool cho việc CPU bound: hàng đợi có giới hạn, quá tải thì báo lỗi
var cpuPool = new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(500), named("resize"),
        new ThreadPoolExecutor.AbortPolicy());

// Việc chờ I/O: mỗi task một virtual thread, giới hạn đồng thời bằng Semaphore
var dbPermits = new Semaphore(30);              // = số connection của HikariCP
try (var io = Executors.newVirtualThreadPerTaskExecutor()) {
    io.submit(() -> {
        dbPermits.acquire();
        try { return repo.load(id); } finally { dbPermits.release(); }
    });
}

// ThreadLocal: set ở đâu thì remove() trong finally ở đó
try {
    CURRENT_USER.set(user);
    handle(request);
} finally {
    CURRENT_USER.remove();
}
```

Ngôn ngữ khác: Go dùng channel có buffer hoặc `semaphore.Weighted`; C# có `SemaphoreSlim` và `Channel.CreateBounded`; Node.js giới hạn bằng `p-limit` hoặc `UV_THREADPOOL_SIZE`. Demo dưới đây chạy trên JDK 21 (riêng phần pinning có thêm số đo JDK 25); nên đọc [phần 1](/posts/thread-va-concurrency-co-ban) (interrupt) và [phần 2](/posts/race-condition-volatile-deadlock) (race condition, happens-before) trước.

::::deep[ExecutorService: vì sao cần pool, các cách nộp task]
Tomcat, `@Async`, `@Scheduled`, Kafka consumer đều chạy trên **thread pool**, và phần lớn sự cố thread ở production (OOM vì hàng đợi phình, app tắt không xong, người A thấy dữ liệu người B) nằm ở cấu hình pool.

`new Thread()` cho mỗi việc thì **tốn** (stack ~1 MB, system call), **không giới hạn** (1 vạn request = 1 vạn thread = hết bộ nhớ hoặc vượt giới hạn OS) và **không có chỗ quản lý chung** (đặt tên, bắt lỗi, tắt gọn). Pool giữ sẵn vài thread và một hàng đợi task; `ExecutorService` là interface để nộp task và quản lý vòng đời.

```java
ExecutorService pool = ...;
pool.execute(runnable);                 // fire-and-forget
Future<T> f = pool.submit(callable);    // lấy kết quả qua Future
List<Future<T>> all = pool.invokeAll(tasks, 2, TimeUnit.SECONDS); // chờ tất cả, có hạn chót
```

Task là lambda của `Runnable` hay `Callable`; vì sao lambda gán được cho chúng: [bài Lambda và Stream API](/posts/lambda-va-stream-api).
::::

::::deep[`ThreadPoolExecutor`: tham số thật sự, demo 7 task, ThreadFactory]
`Executors.newXxx()` chỉ là lối tắt; production nên tự khai báo và hiểu đúng thứ tự xử lý task.

```java
ThreadPoolExecutor pool = new ThreadPoolExecutor(
        2, 4,                                   // corePoolSize = 2, maximumPoolSize = 4
        30, TimeUnit.SECONDS,                   // thread ngoài core rảnh 30s thì bị huỷ
        new ArrayBlockingQueue<>(2),            // hàng đợi CÓ giới hạn
        named("report"),                        // ThreadFactory: đặt tên thread để đọc log/thread dump
        new ThreadPoolExecutor.AbortPolicy());  // khi đầy: ném RejectedExecutionException
```

| Bước | Điều kiện | Pool làm gì |
| --- | --- | --- |
| 1 | Số thread < `core` | Tạo thread mới, kể cả khi thread khác đang rảnh |
| 2 | Đủ `core` | **Đưa vào hàng đợi** |
| 3 | Hàng đợi **đầy** | Tạo thêm thread tới `max` |
| 4 | Đủ `max` và hàng đợi đầy | Gọi **rejection policy** |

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
Pool chỉ vượt `corePoolSize` khi `queue.offer()` thất bại. Hàng đợi không giới hạn (`LinkedBlockingQueue()` mặc định chứa `Integer.MAX_VALUE`) không bao giờ đầy, nên `maximumPoolSize` **không bao giờ có tác dụng** và rejection policy **không bao giờ chạy**.

Đó là `Executors.newFixedThreadPool(n)` và `newSingleThreadExecutor()`: quá tải là `OutOfMemoryError` trong im lặng.
:::

Nộp 200.000 task giữ 1 KB mỗi cái vào `newFixedThreadPool(2)`: heap lên ~226 MB, không lỗi, không back-pressure, độ trễ tăng vô hạn, cuối cùng `OutOfMemoryError`. `newCachedThreadPool()` hỏng theo chiều ngược lại: `SynchronousQueue` không chứa gì và `max = Integer.MAX_VALUE`, tải đột biến tạo hàng nghìn thread.
::::

::::deep[Rejection policy và kích thước hàng đợi]
| Policy | Khi pool và hàng đợi đầy | Dùng khi |
| --- | --- | --- |
| `AbortPolicy` (mặc định) | Ném `RejectedExecutionException` | Báo lỗi rõ: trả 503/429, retry sau |
| `CallerRunsPolicy` | Thread **nộp task** tự chạy nó | Back-pressure: người nộp chậm lại |
| `DiscardPolicy` | Lặng lẽ bỏ task mới | Hầu như không nên |
| `DiscardOldestPolicy` | Bỏ task cũ nhất, nộp task mới | Chỉ cần bản mới nhất (vị trí, giá) |

Kích thước hàng đợi tính từ độ trễ chấp nhận được: 1.000 task, mỗi task 50 ms, 10 thread thì task cuối chờ ~5 s; SLA 1 s thì hàng đợi đó quá dài.

Hàng đợi không giới hạn chỉ dời lỗi sang chỗ khác: độ trễ tăng vô hạn rồi OOM, và khi pod chết thì mọi task trong hàng đợi (chỉ nằm trong RAM) mất hết.

- **Abort**: fail fast, caller tự quyết (trả 503, đẩy vào message queue bền vững để xử lý sau). Rõ nhất, dễ quan sát qua metric.
- **CallerRuns**: back-pressure miễn phí, nhưng thread nộp có thể là thread xử lý HTTP hay event loop (Netty, Kafka consumer); bắt nó chạy task nặng sẽ nghẽn thứ quan trọng hơn.
- **Discard/DiscardOldest**: chỉ khi mất dữ liệu là chấp nhận được và có metric đếm task bị bỏ.
::::

::::deep[Exception trong task: `submit`, `execute`, `@Async`]
:::pitfall[Exception trong task nộp bằng `submit()` bị nuốt cho tới khi gọi `get()`]{level=mid}
`submit(...)` **cất exception vào `Future`**: không log, không handler; không ai gọi `future.get()`/`join()` hay gắn `exceptionally`/`whenComplete` thì lỗi biến mất.
:::

`execute(runnable)`: exception giết thread worker (pool tạo thread khác thay) và tới `UncaughtExceptionHandler`, mặc định in stack trace ra stderr.

Task fire-and-forget thì dùng `execute` hoặc tự `try/catch` + log. `@Async` trả `void` thì lỗi vào `AsyncUncaughtExceptionHandler`.

Lỗi đi qua chuỗi `CompletableFuture` bị gói trong `CompletionException`, còn `@Async` tự gọi trong cùng class thì chạy đồng bộ: cả hai có ở [phần 4: CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo).
::::

::::deep[Chọn số thread: công thức, Little's Law, bulkhead]
| Loại việc | Công thức | Ví dụ |
| --- | --- | --- |
| **CPU bound** | `số thread ≈ số core` (hoặc +1) | Thêm nữa chỉ tăng context switch |
| **I/O bound** | `số thread ≈ số core × (1 + thời gian chờ / thời gian tính)` | 8 core, chờ DB 90 ms, tính 10 ms: `8 × (1 + 9) = 80` |
| **Định luật Little** | `số việc đồng thời = throughput × độ trễ` | 400 request/s × 0,25 s → khoảng 100 việc đồng thời |
| **Giới hạn phía sau** | Không vượt tài nguyên hẹp nhất | 200 thread gọi DB, HikariCP chỉ 20 connection: 180 thread ngồi chờ |

Tách pool theo loại việc (**bulkhead**): một pool cho payment, một cho email; payment chậm chỉ làm cạn pool của nó.

- Little's Law để ước lượng thread, connection, server: [Ước lượng back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope). Connection pool: [ORM và JPA](/posts/orm-va-jpa).
- "Đo lại dưới tải thật" là load test có mục tiêu từ SLO, nhìn p99 và độ bão hoà của pool: [Performance test](/posts/performance-test-load-stress-soak).
- Bulkhead như vách ngăn khoang tàu. `@Scheduled` của Spring mặc định chỉ có một thread, xem bài [Cron job](/posts/cron-job).
- Ở hàng triệu task mỗi giây, chính hàng đợi thành nút thắt (`ArrayBlockingQueue` dùng một `ReentrantLock` cho cả put lẫn take). LMAX Disruptor thay bằng ring buffer cấp phát sẵn, CAS và padding chống false sharing.
::::

::::deep[Tắt pool đúng cách, Spring và try-with-resources]
Thread trong pool là non-daemon, quên tắt thì JVM không thoát; tắt bằng `shutdown()` → chờ có hạn → `shutdownNow()`.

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

| Lệnh | Tác dụng |
| --- | --- |
| `shutdown()` | Không nhận task mới (nộp thêm bị reject), task trong hàng đợi vẫn chạy |
| `shutdownNow()` | Interrupt thread đang chạy, trả về task chưa chạy; task chỉ dừng nếu tôn trọng interrupt ([phần 1](/posts/thread-va-concurrency-co-ban), mục 4) |

Trong Spring, executor là bean (`ThreadPoolTaskExecutor`) nên được tắt cùng context. Bật `spring.task.execution.shutdown.await-termination=true` và đặt `await-termination-period` để task đang chạy có thời gian hoàn tất khi deploy.

:::til[`ExecutorService` dùng được với try-with-resources từ Java 19]{level=mid}
Từ Java 19, `ExecutorService` kế thừa `AutoCloseable`. `close()` mặc định gọi `shutdown()`, chờ mọi task xong (không timeout), và nếu thread đang chờ bị interrupt thì gọi `shutdownNow()`. Với tác vụ ngắn trong một method:

`try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) { ... }`

Ra khỏi khối là mọi task đã xong. Pool sống suốt đời app thì vẫn cần `shutdown` + `awaitTermination` + `shutdownNow` có timeout.
:::
::::

::::deep[Virtual thread: cơ chế, demo 10.000 việc, Spring Boot]
Thread do JVM quản lý, rẻ tới mức tạo hàng triệu; chặn chờ I/O thì JVM tháo nó khỏi OS thread, nên code chặn tuần tự vẫn phục vụ rất nhiều kết nối. Chính thức từ Java 21 (JEP 444).

| | Platform thread | Virtual thread (JEP 444) |
| --- | --- | --- |
| Chạy trên | Một **OS thread**, ~1 MB stack | Vài **carrier thread** (`ForkJoinPool`, mặc định bằng số core); stack trên heap, vài trăm byte tới vài KB |
| Khi chặn | Giữ chỗ OS thread | JVM **unmount** khỏi carrier, I/O xong gắn lại |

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

10.000 việc chờ 1 giây: pool 200 thread cần 50 lượt (50 s), virtual thread xong ~1 s. Nó tăng **throughput** cho việc chờ I/O, không giảm **latency**, không giúp việc CPU bound.

- OS chịu vài nghìn platform thread. Thao tác chặn gây unmount: sleep, socket, `BlockingQueue`, `ReentrantLock`, và từ JDK 24 cả `synchronized`; I/O xong gắn lại vào một carrier bất kỳ.
- Trước đây thread chờ DB 100 ms vẫn giữ OS thread, nên người ta chuyển sang reactive (WebFlux), đổi lại code khó đọc, khó debug.
- Khi unmount, stack được cất lên heap. Bên dưới, socket đăng ký vào poller dùng epoll trên Linux: [I/O model: blocking, non-blocking, epoll và file descriptor](/posts/io-model-epoll-va-file-descriptor).
- Tạo bằng `Thread.ofVirtual().start(r)`, `Thread.startVirtualThread(r)` hoặc `Executors.newVirtualThreadPerTaskExecutor()`. Spring Boot 3.2+ (và Boot 4): `spring.threads.virtual.enabled=true` để Tomcat và `@Async` dùng virtual thread.
- Các thay đổi khác của Java 17–25 (record, sealed, pattern matching, `javax` → `jakarta`): [bài Java 17, 21 và 25](/posts/java-17-21-record-sealed-pattern-matching).
- **Structured concurrency** (`StructuredTaskScope`) vẫn là preview: lần thứ 5 ở JDK 25 (JEP 505), thứ 6 ở JDK 26, thứ 7 ở JDK 27. Dùng trong production nghĩa là bật `--enable-preview` và chấp nhận API còn đổi.

:::tradeoff[Pool platform thread vs virtual thread]{level=senior}
| | Pool platform thread | Virtual thread |
| --- | --- | --- |
| Số lượng | Vài chục tới vài trăm; pool là **giới hạn đồng thời** tự nhiên | Mỗi task một thread |
| Hợp với | **CPU bound** (bằng số core), nhiều `synchronized` quanh I/O nếu còn ở Java 21–23, native/JNI chặn lâu | **I/O bound độ đồng thời cao** (DB/HTTP, fan-out), code chặn dễ đọc thay vì reactive |

- **Đừng pool virtual thread**; **giới hạn đồng thời bằng `Semaphore`**, không thì 10.000 virtual thread cùng lao vào DB có 20 connection.
- **Hạn chế `ThreadLocal` nặng**: một triệu thread là một triệu bản cache; dùng `ScopedValue` (chính thức ở Java 25, JEP 506).
:::

Pool cố định số virtual thread là mất hết lợi ích của chúng. Không có `Semaphore` thì cũng dễ vượt rate limit của API ngoài. Vì sao số connection của HikariCP vẫn tính theo Little's Law và `connectionTimeout` thành chốt chặn khi có virtual thread: xem [Connection pool và HikariCP](/posts/connection-pool-hikaricp).
::::

::::deep[Pinning: JDK 21–23, JEP 491 ở JDK 24 và những chỗ vẫn còn ghim]
Virtual thread bị **ghim** (pinned) khi chặn mà không tháo khỏi carrier được; mỗi lần ghim chiếm một carrier, mà carrier chỉ bằng số core.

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

Monitor **riêng** từng task, không tranh chấp, vậy mà trên JDK 21 `synchronized` chậm gần 100 lần vì 10 carrier bị ghim. Bài lab tương tự (1.000 lần chặn 100 ms trong `synchronized`) chạy trên JDK 25 chỉ mất 128 ms.

:::til[Java 24 gỡ bỏ pinning với `synchronized` (JEP 491)]{level=senior}
Từ **Java 24** (JEP 491), virtual thread nhả carrier khi chặn trong `synchronized`, khi chờ lấy monitor và khi `Object.wait()`. Production nên chạy LTS **Java 25** thay vì 21; trên 24+ không cần "đổi hết `synchronized` sang `ReentrantLock`", chỉ chọn `ReentrantLock` khi cần `tryLock`, timeout hay `Condition`.
:::

Vẫn còn ghim sau JEP 491:

- Native method hoặc Foreign Function & Memory API gọi ngược lại code Java rồi chặn.
- Chặn trong class initializer (khối `static`), hoặc chờ thread khác chạy xong class initializer.
- Ở Java 21–23, nhiều thư viện (JDBC driver, HTTP client, connection pool) chặn trong `synchronized`, nên app bật virtual thread có thể nghẽn.

Tìm chỗ bị ghim: trên JDK 21–23 chạy `-Djdk.tracePinnedThreads=short` để JVM in chỗ bị ghim (`reason:MONITOR`, kèm dòng code). Từ JDK 24 thuộc tính này bị bỏ, đặt cũng không có tác dụng; dùng sự kiện JFR `jdk.VirtualThreadPinned`, nay ghi cả lý do bị ghim và carrier thread.
::::

::::deep[ThreadLocal: demo rò dữ liệu, ThreadLocalMap, context bị mất]
`ThreadLocal<T>` cho mỗi thread một bản riêng; thread trong pool không chết, nên giá trị không `remove()` sang task kế tiếp trên đúng thread đó. Framework dùng nhiều: `SecurityContextHolder`, `TransactionSynchronizationManager`, MDC của logging (trace id).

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
Hậu quả: **sai dữ liệu/bảo mật** (request sau đọc user, tenant, trace id của request trước) và **rò bộ nhớ**. Quy tắc: `set` ở đâu thì `remove()` trong `finally` ở đó.
:::

- `ThreadLocalMap` giữ key dạng weak reference nhưng **value là strong reference**; pool sống suốt đời app nên value (có khi cả một cache lớn) không được thu hồi. Ở app server cũ, value giữ classloader của webapp, redeploy nhiều lần là hết Metaspace.
- Đẩy MDC/SecurityContext sang executor khác thì dùng `TaskDecorator` của Spring để copy vào và dọn sau khi task xong.
- Thread mới **không** tự thừa hưởng ThreadLocal của thread tạo ra nó.

Mặt kia là context **bị mất** khi nhảy thread: trace id trong MDC và span OpenTelemetry nằm trong `ThreadLocal`, nên task đẩy sang executor tự tạo ghi log thiếu trace id và sinh span không có cha. Bài [Distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry), mục "Context bị mất ở đâu", liệt kê các chỗ đó (`ExecutorService`, `CompletableFuture.supplyAsync`, `@Async`, message broker, job đọc outbox) và cách mang context theo bằng `Context.current().wrap(...)` hoặc `Context.taskWrapping(executor)`.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết executor chạy được ngay trong demo; phần bạn phải tự kiểm là giới hạn, hàng đợi, đường tắt và context đi theo task.

**Giao cho AI:** viết load test đo wall time và `getPeakThreadCount()`; sinh cấu hình `ThreadPoolExecutor` từ số liệu bạn đưa. Tóm tắt thread dump hay bản ghi JFR thành "pool nào đầy, thread nào chờ gì".

**Tự kiểm trong code AI viết:**

- [ ] Không có `Executors.newFixedThreadPool`, `newCachedThreadPool` trong code production; hàng đợi có giới hạn.
- [ ] Rejection policy được chọn có chủ đích, có metric hoặc log khi reject.
- [ ] Mọi `submit()` có người đọc `Future` hoặc có `try/catch` + log trong task.
- [ ] Pool tự tạo được tắt: bean Spring, try-with-resources, hoặc `shutdown()` + `awaitTermination` có hạn.
- [ ] Virtual thread không bị pool; có `Semaphore` hay giới hạn bằng connection pool trước tài nguyên phía sau.
- [ ] Mọi `ThreadLocal.set` có `remove()` trong `finally`; MDC và trace context được mang sang executor khác.
- [ ] Ghi rõ JDK đang chạy: lời khuyên về `synchronized` khác nhau giữa JDK 21 và JDK 24+.

**Prompt mẫu:**

```text
Service chạy JDK 25, 8 core, HikariCP 30 connection. Dưới đây là mọi chỗ tạo executor.
1. Với từng executor: số thread, kích thước hàng đợi, rejection policy, ai tắt nó.
2. Chỉ ra executor nào có hàng đợi không giới hạn hoặc số thread vượt 30 connection.
3. Tìm submit() không ai đọc Future và ThreadLocal.set không có remove().
4. Đề xuất cấu hình mới kèm phép tính (Little's Law), chưa sửa code tới khi tôi đồng ý.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt bản AI viết, chọn giữa hai thiết kế, đọc một sự cố.

### Bài 1: Duyệt hàm lấy giá AI viết

100 mã sản phẩm, `fetchPrice(id)` mất 100–300 ms, thỉnh thoảng lỗi, hiếm khi treo. Nhà cung cấp cho tối đa 10 request đồng thời; cả lô xong trong 4 giây, trả cả danh sách lỗi. AI viết bản dưới, kèm mô tả "an toàn vì máy chỉ có 10 core". Tìm lỗi và viết lại.

```java
Map<Integer, Long> fetchAll(List<Integer> ids) throws Exception {
    Map<Integer, Long> prices = new HashMap<>();
    try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
        var futures = ids.stream().map(id -> ex.submit(() -> fetchPrice(id))).toList();
        for (int i = 0; i < ids.size(); i++) prices.put(ids.get(i), futures.get(i).get());
    }
    return prices;
}
```

::::deep[Lời giải Bài 1: virtual thread + Semaphore + invokeAll có timeout]
Ba lỗi. Số core không giới hạn số virtual thread: 100 request lao vào cùng lúc. Không có hạn chót, một request treo là cả lô treo. Một `get()` ném lỗi là mất toàn bộ kết quả.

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

- Mỗi request một virtual thread; `Semaphore(10)` là giới hạn đồng thời thật (đo được tối đa 10 request cùng lúc).
- `invokeAll` có timeout trả về khi mọi task xong hoặc hết hạn; task chưa xong bị `cancel(true)` nên thread bị interrupt và thoát khỏi `sleep`.
- `Future.state()`, `resultNow()`, `exceptionNow()` (Java 19) phân loại kết quả không cần try/catch. Một lỗi không làm hỏng cả lô.
- Dùng platform thread thì đổi sang `Executors.newFixedThreadPool(10)` và bỏ semaphore, vì kích thước pool lúc đó chính là giới hạn.
::::

### Bài 2: Chọn giữa hai thiết kế

Service chạy trên máy 8 core. (a) Job resize ảnh, thuần CPU. (b) Mỗi request gọi DB mất 40 ms và xử lý 10 ms CPU; HikariCP có 30 connection. AI đề xuất: **A** một pool 200 platform thread cho cả hai việc; **B** pool riêng cho (a), virtual thread cho (b). Chọn, nêu số thread, và nói điều gì làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
- Chọn **B**: tách hai loại việc (bulkhead), job resize không được chiếm chỗ của request.
- (a) CPU bound: 8 thread (hoặc 9). Nhiều hơn chỉ thêm context switch.
- (b) Theo công thức: `8 × (1 + 40/10) = 40` thread. Nhưng chỉ có 30 connection, thread thứ 31 trở đi chỉ ngồi chờ; với pool platform thread đặt khoảng 30 thread cho phần gọi DB, hàng đợi có giới hạn. Với virtual thread thì `Semaphore(30)` hoặc dựa vào `connectionTimeout` của Hikari làm chốt chặn. Đo lại dưới tải thật (CPU, thời gian chờ connection trong metric của Hikari, p99 latency). Muốn nhiều hơn thì tăng connection pool, nhưng nó cũng có giới hạn phía DB.
- Lựa chọn đổi khi: còn chạy JDK 21–23 và driver chặn trong `synchronized` (virtual thread bị ghim, giữ pool platform thread), hoặc phần (b) thực ra nặng CPU.
::::

### Bài 3: Đọc một sự cố

Service JDK 21, máy 10 core, vừa bật `spring.threads.virtual.enabled=true`. Throughput giảm từ 1.200 xuống 90 request/s, CPU 5%. JFR có hàng nghìn sự kiện `jdk.VirtualThreadPinned`, stack trace dừng trong `synchronized` của JDBC driver cũ. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Pinning**: driver chặn I/O bên trong `synchronized`, mỗi virtual thread giữ chặt một trong 10 carrier, nên chỉ 10 request chạy cùng lúc dù có hàng nghìn virtual thread.
- 15 phút: tắt lại cờ (`spring.threads.virtual.enabled=false`) để Tomcat quay về pool platform thread, lưu bản ghi JFR làm bằng chứng.
- Sửa gốc: nâng lên JDK 25 (JEP 491 có từ 24) hoặc nâng driver bản đã bỏ `synchronized` quanh I/O; chạy load test lại và kiểm tra `jdk.VirtualThreadPinned` chỉ còn các ca native.
::::

## Ghi nhớ

- [ ] Kể được 4 bước `ThreadPoolExecutor` xử lý một task, và vì sao `newFixedThreadPool` không bao giờ reject.
- [ ] Biết khi nào chọn `AbortPolicy`, khi nào `CallerRunsPolicy`, và tính kích thước hàng đợi từ SLA.
- [ ] Tính được số thread cho CPU bound, I/O bound, và chỉ ra tài nguyên phía sau đang chặn.
- [ ] Tắt pool: `shutdown()` → `awaitTermination` có hạn → `shutdownNow()`.
- [ ] Virtual thread tăng throughput, không giảm latency; không pool nó; biết pinning còn xảy ra ở đâu từ JDK 24.
- [ ] `ThreadLocal` trong pool: `set` ở đâu thì `remove()` trong `finally` ở đó.
- [ ] Duyệt code executor do AI viết theo checklist ở mục 5, hỏi rõ đang chạy JDK nào.

## Tham khảo

- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [JEP 505: Structured Concurrency (Fifth Preview)](https://openjdk.org/jeps/505), [JEP 525](https://openjdk.org/jeps/525), [JEP 533](https://openjdk.org/jeps/533)
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506)
- [Spring Boot: Common Application Properties](https://docs.spring.io/spring-boot/appendix/application-properties/index.html): `spring.threads.virtual.enabled`
- [JDK 27 (OpenJDK)](https://openjdk.org/projects/jdk/27/): structured concurrency bản preview thứ bảy

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| graceful shutdown | /ˈɡreɪsfəl ˈʃʌtdaʊn/ | tắt êm, cho việc đang làm hoàn tất | "On SIGTERM we drain the executor with a graceful shutdown." |
| back-pressure | /bæk ˈprɛʃər/ | áp lực ngược, làm chậm bên gửi | "`CallerRunsPolicy` gives you back-pressure for free." |
| bounded queue | /ˈbaʊndɪd kjuː/ | hàng đợi có giới hạn | "A bounded queue turns overload into a visible rejection instead of an OOM." |
| reject | /rɪˈdʒɛkt/ | từ chối | "When the queue is full, the executor rejects the task." |
| pinning | /ˈpɪnɪŋ/ | bị ghim (virtual thread không nhả carrier) | "Blocking inside `synchronized` caused pinning on Java 21." |
| carrier thread | /ˈkæriər θrɛd/ | thread nền chở virtual thread | "Virtual threads are mounted on a small pool of carrier threads." |
| throughput | /ˈθruːpʊt/ | lưu lượng xử lý | "Virtual threads raise throughput, not per-request latency." |
| leak | /liːk/ | rò rỉ | "Forgetting `remove()` on a ThreadLocal leaks data across requests." |
