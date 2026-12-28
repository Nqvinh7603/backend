---
title: "ExecutorService, thread pool và virtual thread trong Java"
description: "SMTP chậm từ 50 ms lên 2 giây, hàng đợi phình tới 200.000 email rồi pod chết mà log không có dòng nào. Chọn hàng đợi, số thread và cách từ chối việc thế nào, và khi nào virtual thread thay được pool."
date: 2026-11-17
area: concurrency
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [executorservice, thread-pool, rejection-policy, virtual-threads, threadlocal]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · **3. ExecutorService và virtual thread** · [4. CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
Một executor cần trả lời được ba câu: bao nhiêu việc chạy cùng lúc, bao nhiêu việc được đứng chờ, và đầy rồi thì làm gì. `newFixedThreadPool` bỏ trống hai câu sau, nên quá tải là hết bộ nhớ. Việc chủ yếu ngồi chờ mạng hay database thì dùng virtual thread, kèm một `Semaphore` để không làm ngập thứ phía sau.
:::

::::sheet
### Vì sao cần thread pool
Tạo một OS thread cho mỗi việc vừa **tốn** (stack ~1 MB), vừa **không giới hạn**. **Thread pool** giữ sẵn vài thread và một hàng đợi task; `ExecutorService` là interface để nộp task và quản lý lifecycle.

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
| 1.000 task `synchronized` chờ 100 ms, JDK 21, 10 core | 10.394 ms (pinning) |

### ThreadLocal trong pool
Thread trong pool không chết sau mỗi task, nên giá trị không `remove()` sẽ rò sang **task kế tiếp**. `set` ở đâu thì `remove()` trong `finally` ở đó.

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
- Số thread bị giới hạn bởi tài nguyên hẹp nhất phía sau.
### Điểm phỏng vấn
- Khi nào pool tạo thêm thread vượt core? → Chỉ khi hàng đợi đã đầy.
- Virtual thread có làm code nhanh hơn? → Không, chỉ tăng throughput cho việc chờ I/O.
- Chọn số thread thế nào? → Công thức khởi đầu, giới hạn theo DB, đo dưới tải.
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

Service gửi email qua `Executors.newFixedThreadPool(10)`. Bình thường mỗi email mất 50 ms, mười thread gửi được 200 cái mỗi giây, dư sức. Tới đợt khuyến mãi, máy chủ SMTP chậm đi, mỗi email mất 2 giây. Cũng mười thread đó giờ gửi được 5 cái mỗi giây, còn email mới thì vẫn đổ vào như cũ.

Phần chưa gửi được nằm trong hàng đợi. Nó lên tới 200.000, heap tăng đều, rồi pod chết vì `OutOfMemoryError`. Trong log không có dòng nào báo quá tải trước đó, và cả 200.000 email mất theo pod.

## Pool chỉ thêm thread khi hàng đợi đã đầy

`newFixedThreadPool` dùng một hàng đợi không có giới hạn. Muốn có giới hạn thì tự tạo `ThreadPoolExecutor`. Thứ tự nó nhận việc hơi ngược với điều người ta hay đoán.

```mermaid
flowchart LR
  T["Task mới"] --> C{"đủ core?"}
  C -->|"rồi"| Q{"hàng đợi còn chỗ?"}
  Q -->|"hết"| M{"dưới max?"}
  M -->|"không"| R["reject"]
```

Lấy một pool có core 10, max 50, hàng đợi 500 chỗ, rồi đổ việc chậm vào. Tới việc thứ 510 vẫn chỉ có 10 thread chạy, vì 500 việc kia còn chỗ để chờ. Việc thứ 511 mới làm pool mở thêm thread thứ 11. Việc thứ 551 thì bị từ chối. Vậy nên với hàng đợi không giới hạn, đặt max bao nhiêu cũng như không.

```java
var cpuPool = new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(500),                 // hàng đợi có giới hạn
        new ThreadPoolExecutor.AbortPolicy());         // đầy: RejectedExecutionException
```

Tham số cuối là việc phải làm khi đầy. `AbortPolicy` ném lỗi để bạn trả 503 cho người gọi, mình thường bắt đầu từ đây vì nó lộ ra ngay. `CallerRunsPolicy` bắt thread đang nộp việc tự làm việc đó, nhờ vậy bên gửi chậm lại theo. Đừng dùng nó khi bên gửi là event loop của Netty hay thread đọc Kafka.

Riêng email thì từ chối cũng là mất. Việc không được phép mất thì ghi xuống bảng hoặc message broker trước, pool trong bộ nhớ chỉ là chỗ xử lý.

## Bao nhiêu thread là vừa

Việc thuần tính toán thì số thread bằng số core, thêm nữa chỉ tổ giành nhau CPU. Việc có chờ thì tính thêm phần chờ: số core nhân với (1 + thời gian chờ chia thời gian tính). Máy 8 core, mỗi việc chờ database 40 ms và tính 10 ms thì khoảng 40 thread.

Con số đó mới là chỗ bắt đầu. Pool kết nối database chỉ có 20 connection thì mở 200 thread cũng có 180 cái đứng xếp hàng. Hãy tìm thứ hẹp nhất phía sau, đặt theo nó, rồi đo khi có tải thật. Và mỗi loại việc nên có pool riêng, để email chậm không chiếm hết thread của việc thanh toán.

## Khi phần lớn thời gian là chờ

Gọi HTTP hay database thì thread gần như chỉ ngồi đợi. Từ Java 21 có virtual thread cho kiểu việc này. Lúc nó chờ I/O, JVM gỡ nó khỏi thread thật (carrier thread) để thread thật đi làm việc khác, nên mở cả chục nghìn cái cũng được. Mỗi việc một virtual thread, xong thì bỏ, không cần pool.

```java
var dbPermits = new Semaphore(30);                     // = số connection HikariCP
try (var io = Executors.newVirtualThreadPerTaskExecutor()) {   // close() chờ mọi task xong
    io.submit(() -> {
        dbPermits.acquire();
        try { return repo.load(id); } finally { dbPermits.release(); }
    });
}
```

Bỏ pool đi thì cũng mất luôn cái giới hạn mà pool đang giữ hộ. `Semaphore` ở trên thay vào chỗ đó: 30 việc được chạm vào database cùng lúc, số còn lại chờ, mà chờ bằng virtual thread thì rẻ. Từng request không nhanh hơn, server chỉ phục vụ được nhiều request cùng lúc hơn. Việc nặng CPU vẫn để ở pool cố định.

Đang ở JDK 21 tới 23 thì xem kỹ trước khi bật. Ở các bản đó, chờ I/O trong khối `synchronized` làm virtual thread giữ chặt luôn thread thật, gọi là pinning. JDK 24 đã sửa chuyện này, chỉ còn vài trường hợp như chờ trong code native.

## Ba thứ mất mà không ai báo

Exception là thứ đầu tiên. `submit()` cất lỗi vào `Future`, không ai gọi `get()` thì lỗi nằm yên trong đó, log không có gì. Hoặc là đọc `Future`, hoặc là bọc `try/catch` rồi ghi log ngay trong task.

Thứ hai là ranh giới giữa các request. Thread trong pool được dùng lại, nên `ThreadLocal` mà quên dọn thì người sau thấy dữ liệu của người trước:

```java
try { CURRENT_USER.set(user); handle(request); }
finally { CURRENT_USER.remove(); }                     // set ở đâu, remove ở đó
```

Thứ ba là việc đang làm dở lúc deploy. Gọi `shutdown()` để ngừng nhận việc mới, `awaitTermination` chờ tối đa chừng 30 giây, hết giờ thì `shutdownNow()`. Pool do Spring Boot tạo sẵn thì bật `spring.task.execution.shutdown.await-termination` và đặt `await-termination-period`, mặc định nó không chờ.

Gọi nhiều việc rồi ghép kết quả lại thì đọc tiếp [phần 4 về CompletableFuture](https://steelreed.com/posts/completablefuture-va-lap-trinh-bat-dong-bo/).

## Bài tập

### Bài 1: Duyệt hàm lấy giá

`fetchPrice(id)` mất 100 tới 300 ms, thỉnh thoảng lỗi hoặc treo. Nhà cung cấp cho tối đa 10 request cùng lúc, và 100 mã phải xong trong 4 giây. AI viết hàm này, kèm câu "an toàn vì máy chỉ có 10 core". Tìm lỗi rồi sửa.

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

::::deep[Lời giải Bài 1]
Số core không giới hạn được virtual thread. Cả 100 request lao đi cùng lúc và nhà cung cấp trả 429. Viết một `fetchPrice` giả đếm số lời gọi đồng thời cao nhất, bạn sẽ thấy nó ra 100.

Hai lỗi còn lại nằm ở lúc lấy kết quả. Không có hạn chót nên một request treo là cả hàm treo. Và chỉ cần một `get()` ném lỗi là mất luôn những giá đã lấy được.

Sửa: bọc `fetchPrice` bằng `Semaphore(10)`, nộp tất cả bằng `invokeAll(tasks, 4, SECONDS)` để việc quá hạn bị huỷ, rồi đọc từng `Future` và gom lỗi vào một map `failures` trả về cùng kết quả.
::::

### Bài 2: Bật virtual thread xong thì chậm đi

JDK 21, máy 10 core, vừa bật `spring.threads.virtual.enabled=true`. Throughput rớt từ 1.200 xuống 90 request/s mà CPU chỉ 5%. JFR có hàng nghìn sự kiện `jdk.VirtualThreadPinned`, stack dừng trong `synchronized` của một JDBC driver cũ. Chuyện gì đang xảy ra, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Driver chờ I/O ngay trong `synchronized`, nên mỗi virtual thread giữ chặt một thread thật. Máy có 10 thread thật, vậy là chỉ khoảng 10 request chạy được cùng lúc, số còn lại chờ. CPU thấp vì ai cũng đang chờ.

Trong 15 phút đầu, tắt cờ đó để Tomcat quay về pool cũ, và giữ lại bản ghi JFR.

Sửa gốc bằng cách nâng lên JDK 25 hoặc nâng driver. Chạy lại load test rồi mới bật cờ, và kiểm xem `jdk.VirtualThreadPinned` còn xuất hiện không. Nếu còn thì đó là chỗ chờ trong code native.
::::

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
