---
title: "ExecutorService, thread pool và virtual thread trong Java"
description: "ThreadPoolExecutor thật sự hoạt động thế nào, hàng đợi có giới hạn và rejection policy, chọn số thread, tắt pool đúng cách, virtual thread Java 21, pinning và rò rỉ ThreadLocal."
date: 2026-11-17
area: concurrency
level: senior
kind: concept
series: backend-fundamentals
tags: [executorservice, thread-pool, rejection-policy, virtual-threads, threadlocal]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · **3. ExecutorService và virtual thread**

Code production hiếm khi tự gọi `new Thread()`. Tomcat, `@Async`, `@Scheduled`, Kafka consumer đều chạy trên **thread pool**, và phần lớn sự cố về thread ở production (OOM vì hàng đợi phình to, app tắt không xong, request của người A thấy dữ liệu của người B) nằm ở cách cấu hình và dùng pool.

Phần này đi qua `ExecutorService` và các tham số thật của `ThreadPoolExecutor`, rejection policy, cách chọn số thread, tắt pool đúng cách, virtual thread của Java 21 (và pinning), rồi rò rỉ `ThreadLocal`. Nên đọc [phần 1](/posts/thread-va-concurrency-co-ban) (interrupt) và [phần 2](/posts/race-condition-volatile-deadlock) (race condition, happens-before) trước. Mọi demo đều đã chạy trên JDK 21.

## 1. ExecutorService và thread pool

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
- `shutdownNow()`: interrupt các thread đang chạy và trả về danh sách task chưa chạy. Task chỉ dừng thật nếu tôn trọng interrupt (xem [phần 1](/posts/thread-va-concurrency-co-ban), mục 4).
- Trong Spring, executor là bean (`ThreadPoolTaskExecutor`) nên được tắt cùng context; bật `spring.task.execution.shutdown.await-termination=true` và đặt `await-termination-period` để task đang chạy có thời gian hoàn tất khi deploy.

:::til[`ExecutorService` dùng được với try-with-resources từ Java 19]{level=mid}
Từ Java 19, `ExecutorService` kế thừa `AutoCloseable`. Method `close()` mặc định gọi `shutdown()`, chờ mọi task hoàn thành (không có timeout), và nếu thread đang chờ bị interrupt thì gọi `shutdownNow()`. Vì vậy với các tác vụ ngắn trong một method, có thể viết:

`try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) { ... }`

Khi ra khỏi khối, mọi task đã xong, không lo quên tắt pool. Với pool sống suốt vòng đời app thì vẫn cần chiến lược tắt có timeout như `shutdown` + `awaitTermination` + `shutdownNow`.
:::

## 2. Virtual thread (Java 21)

Thread truyền thống (**platform thread**) là một lớp vỏ mỏng quanh **OS thread**: tốn ~1 MB stack, tạo chậm, và OS chỉ chịu được vài nghìn cái. Với kiểu "mỗi request một thread", khi thread ngồi chờ DB 100 ms thì OS thread đó bị giữ chỗ không làm gì. Đó là lý do người ta phải chuyển sang code reactive (WebFlux) để phục vụ nhiều kết nối, với cái giá là code khó đọc, khó debug.

**Virtual thread** (JEP 444, chính thức từ Java 21) là thread do **JVM** quản lý, rất nhẹ (stack nằm trên heap, chỉ vài trăm byte tới vài KB lúc đầu). JVM chạy chúng trên một nhóm nhỏ **carrier thread** (một `ForkJoinPool`, mặc định bằng số core). Khi virtual thread gọi một thao tác chặn (sleep, socket, `BlockingQueue`, `ReentrantLock`), JVM **tháo** (unmount) nó khỏi carrier, cất stack lên heap, và cho carrier chạy virtual thread khác. Khi I/O xong, nó được gắn lại vào một carrier nào đó và chạy tiếp. Code vẫn viết kiểu tuần tự, chặn bình thường. (Bên dưới, socket của virtual thread được đăng ký vào một poller dùng epoll trên Linux; xem [I/O model: blocking, non-blocking, epoll và file descriptor](/posts/io-model-epoll-va-file-descriptor).)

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

## 3. ThreadLocal và rò rỉ trong thread pool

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

Mặt kia của vấn đề là ngữ cảnh **bị mất** khi việc nhảy sang thread khác: trace id trong MDC và span hiện tại của OpenTelemetry đều nằm trong `ThreadLocal`, nên một task đẩy sang executor tự tạo sẽ ghi log không có trace id và sinh span không có cha. Bài [Distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry), mục "Context bị mất ở đâu", liệt kê các chỗ đó (`ExecutorService`, `CompletableFuture.supplyAsync`, `@Async`, message broker, job đọc outbox) và cách mang context theo bằng `Context.current().wrap(...)` hoặc `Context.taskWrapping(executor)`.

## Bài tập

### Bài 1: Lấy giá song song có giới hạn và hạn chót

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

### Bài 2: Tính kích thước pool

Đề: service chạy trên máy 8 core. (a) Job resize ảnh, thuần CPU. (b) Mỗi request gọi DB mất 40 ms và xử lý 10 ms CPU; HikariCP có 30 connection. Chọn số thread.

Lời giải:
- (a) CPU bound: 8 thread (hoặc 9). Nhiều hơn chỉ thêm context switch.
- (b) Theo công thức: `8 × (1 + 40/10) = 40` thread. Nhưng chỉ có 30 connection, nên thread thứ 31 trở đi chỉ ngồi chờ connection; đặt khoảng 30 thread cho phần gọi DB, hàng đợi có giới hạn, và đo lại dưới tải thật (CPU, thời gian chờ connection trong metric của Hikari, p99 latency). Muốn nhiều hơn thì phải tăng connection pool, nhưng nó cũng có giới hạn phía DB.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao dùng thread pool thay vì `new Thread()` cho mỗi việc?]{level=junior}
Tạo và huỷ OS thread tốn kém (stack khoảng 1 MB, system call), và không có giới hạn: tải tăng đột biến là số thread tăng theo tới khi hết bộ nhớ. Pool tái sử dụng một số thread cố định, có hàng đợi và giới hạn rõ ràng, và là chỗ duy nhất để đặt tên thread, bắt lỗi và tắt gọn khi app dừng. Riêng virtual thread (Java 21) thì rẻ, không cần pool; khi đó giới hạn đồng thời bằng `Semaphore`.
:::

### Mid

:::interview[`execute()` và `submit()` của `ExecutorService` khác nhau thế nào khi task ném exception?]{level=mid}
`execute(Runnable)` không trả gì; exception làm thread worker chết, đi tới `UncaughtExceptionHandler` (mặc định in ra stderr) và pool tạo thread thay thế. `submit(...)` trả `Future`; exception bị cất vào Future và chỉ lộ ra khi gọi `get()` (dưới dạng `ExecutionException`). Không ai gọi `get()` thì lỗi mất hẳn.
:::

:::interview[Bạn chọn số thread cho một thread pool như thế nào?]{level=mid}
CPU bound: xấp xỉ số core. I/O bound: số core × (1 + thời gian chờ / thời gian tính), hoặc dùng định luật Little (đồng thời = throughput × độ trễ). Sau đó chặn bởi tài nguyên phía sau (connection pool DB, rate limit của API) và đo lại dưới tải thật. Tách pool theo loại việc (bulkhead) để một phụ thuộc chậm không kéo cả app.
:::

:::interview[`shutdown()` và `shutdownNow()` khác nhau thế nào?]{level=mid}
`shutdown()` ngừng nhận task mới nhưng vẫn chạy hết task đang chạy và task trong hàng đợi. `shutdownNow()` interrupt các thread đang chạy và trả về danh sách task chưa kịp chạy; task chỉ dừng thật nếu tôn trọng interrupt. Cả hai đều không chờ; muốn chờ thì gọi `awaitTermination(timeout)`. Mẫu chuẩn: `shutdown()`, chờ có hạn, hết hạn thì `shutdownNow()` và chờ thêm một chút.
:::

### Senior

:::interview[Vì sao không nên dùng `Executors.newFixedThreadPool` hay `newCachedThreadPool` ở production?]{level=senior}
`newFixedThreadPool` và `newSingleThreadExecutor` dùng `LinkedBlockingQueue` không giới hạn: quá tải thì hàng đợi phình to tới OOM, không có back-pressure, `maximumPoolSize` và rejection policy không bao giờ có tác dụng (pool chỉ vượt core khi hàng đợi đầy). `newCachedThreadPool` có max là `Integer.MAX_VALUE` nên tải đột biến sinh hàng nghìn thread. Nên tự tạo `ThreadPoolExecutor` với hàng đợi có giới hạn, rejection policy có chủ đích (Abort để fail fast, CallerRuns để back-pressure), ThreadFactory đặt tên, và có metric cho kích thước hàng đợi và số task bị từ chối.
:::

:::interview[Virtual thread giúp gì, không giúp gì, và có những bẫy nào?]{level=senior}
Giúp tăng throughput cho việc I/O bound với độ đồng thời cao mà vẫn viết code chặn tuần tự: JVM tháo virtual thread khỏi carrier khi chặn. Không giúp việc CPU bound, không giảm latency từng request. Bẫy: pinning khi chặn trong `synchronized` (Java 21–23, đã gỡ ở 24 qua JEP 491) hoặc native code; không được pool virtual thread, phải giới hạn đồng thời bằng `Semaphore` để không đè sập DB/API phía sau; `ThreadLocal` nặng nhân lên theo số thread, nên cân nhắc `ScopedValue`.
:::

:::interview[`ThreadLocal` gây rò rỉ trong thread pool như thế nào?]{level=senior}
Thread trong pool được tái sử dụng nên giá trị đã `set` mà không `remove` sẽ sang task kế tiếp: sai dữ liệu (request sau thấy user/tenant của request trước) và rò bộ nhớ (value là strong reference trong `ThreadLocalMap` của thread sống mãi; ở app server còn giữ classloader). Luôn `remove()` trong `finally`; khi chuyển ngữ cảnh (MDC, SecurityContext) sang executor khác thì dùng `TaskDecorator` copy vào và dọn sau.
:::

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

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
