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
  T["Task mới"] --> C{"đủ core?"}
  C -->|"rồi"| Q{"hàng đợi còn chỗ?"}
  Q -->|"hết"| M{"dưới max?"}
  M -->|"không"| R["reject"]
```

- `ThreadPoolExecutor`: đủ `core` → vào hàng đợi → hàng đợi **đầy** mới tạo thêm tới `max` → rồi mới reject.
- `newFixedThreadPool` dùng hàng đợi không giới hạn: quá tải không bao giờ reject, chỉ OOM trong im lặng.
- Số thread bị chặn bởi tài nguyên hẹp nhất phía sau (connection DB), không chỉ bởi số core.
- **Virtual thread** tăng throughput cho việc chờ I/O, không giảm latency; đừng pool, giới hạn bằng `Semaphore`.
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

## 1. Vấn đề

Đợt khuyến mãi, service gửi email qua `Executors.newFixedThreadPool(10)`. SMTP chậm từ 50 ms lên 2 s, hàng đợi phình tới **200.000 task**, heap tăng đều rồi pod chết vì `OutOfMemoryError`. Không một dòng log "rejected"; mọi email trong hàng đợi mất theo pod.

## 2. Ý chính

Pool là vài người làm cộng một hàng chờ. Hàng chờ không giới hạn chỉ đổi quá tải thành độ trễ và bộ nhớ, tới khi cả process chết. Pool chỉ vượt `core` khi hàng đợi **đầy**; hàng đợi không bao giờ đầy thì `max` và rejection policy vô dụng.

Mỗi executor phải trả lời ba câu: bao nhiêu việc chạy cùng lúc, bao nhiêu việc được chờ, đầy thì làm gì.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `ThreadPoolExecutor` tự khai báo, hàng đợi có giới hạn | việc CPU bound; mỗi loại việc một pool (bulkhead) | hàng chục nghìn việc chờ I/O cùng lúc |
| Virtual thread mỗi task + `Semaphore` | gọi DB, HTTP, fan-out, code chặn tuần tự | việc thuần CPU; JDK 21–23 với nhiều `synchronized` quanh I/O |
| `AbortPolicy` | báo quá tải rõ: trả 503 hoặc 429 | mất task là không chấp nhận được |
| `CallerRunsPolicy` | back-pressure: người nộp tự chậm lại | thread nộp là event loop (Netty, Kafka consumer) |
| `newFixedThreadPool`, `newCachedThreadPool` | demo, test | production |

### 2.1 Bao nhiêu thread?

- **CPU bound**: ≈ số core.
- **I/O bound**: ≈ core × (1 + chờ / tính). 8 core, chờ DB 40 ms, tính 10 ms: 40 thread.
- Rồi chặn bởi tài nguyên hẹp nhất: 200 thread gọi DB mà HikariCP có 20 connection thì 180 thread ngồi chờ.

### 2.2 Virtual thread khác gì?

Virtual thread do JVM quản lý, rẻ tới mức tạo hàng triệu. Khi chặn chờ I/O, JVM tháo nó khỏi **carrier thread** (OS thread, mặc định bằng số core). Nó bị **ghim** (pinned) khi chặn mà không tháo được: ở JDK 21–23 là chặn bên trong `synchronized`; JDK 24 (JEP 491) đã bỏ trường hợp này, còn lại chủ yếu là native call.

Pool thread không chết, nên `ThreadLocal` không `remove()` sẽ sang task kế tiếp: request ẩn danh bị ghi audit tên người khác.

## 3. Trong Java

Pool khai báo tường minh, virtual thread giới hạn bằng `Semaphore`, `ThreadLocal` dọn đúng chỗ.

```java
var cpuPool = new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(500),                 // hàng đợi có giới hạn
        new ThreadPoolExecutor.AbortPolicy());         // đầy: RejectedExecutionException

var dbPermits = new Semaphore(30);                     // = số connection HikariCP
try (var io = Executors.newVirtualThreadPerTaskExecutor()) {   // close() chờ mọi task xong
    io.submit(() -> {
        dbPermits.acquire();
        try { return repo.load(id); } finally { dbPermits.release(); }
    });
}

try { CURRENT_USER.set(user); handle(request); }
finally { CURRENT_USER.remove(); }                     // set ở đâu, remove ở đó
```

Ngôn ngữ khác: Go dùng channel có buffer hoặc `semaphore.Weighted`; Node.js giới hạn bằng `p-limit`.

::::deep[Exception trong task và tắt pool đúng cách]
- `submit(...)` **cất exception vào `Future`**: không log, không handler. Không ai gọi `get()` thì lỗi biến mất. `execute(...)` thì exception giết worker và tới `UncaughtExceptionHandler`.
- `@Async` trả `void`: lỗi đi tới `AsyncUncaughtExceptionHandler`, mặc định chỉ log.
- Thread trong pool là non-daemon: quên tắt thì JVM không thoát. Tắt bằng `shutdown()` → `awaitTermination` có hạn (ví dụ 30 s) → `shutdownNow()`. Bean Spring (`ThreadPoolTaskExecutor`) được tắt khi context đóng.
- MDC, `SecurityContext` nằm trong `ThreadLocal`, không tự sang executor khác: dùng `TaskDecorator` để mang theo.
::::

## 4. Làm việc với AI

**Giao cho AI:** load test đo wall time và `getPeakThreadCount()`; sinh cấu hình `ThreadPoolExecutor` từ số liệu bạn đưa; tóm tắt thread dump hay JFR thành "pool nào đầy, thread nào chờ gì".

**Tự kiểm trong code AI viết:**

- [ ] Không có `newFixedThreadPool`, `newCachedThreadPool` trong production; hàng đợi có giới hạn.
- [ ] Rejection policy chọn có chủ đích, có metric khi reject.
- [ ] Mọi `submit()` có người đọc `Future` hoặc có `try/catch` + log trong task.
- [ ] Virtual thread không bị pool; có `Semaphore` trước tài nguyên phía sau.
- [ ] Mọi `ThreadLocal.set` có `remove()` trong `finally`; ghi rõ đang chạy JDK nào.

## 5. Bài tập

### Bài 1: Duyệt hàm lấy giá

100 mã sản phẩm, `fetchPrice(id)` mất 100–300 ms, thỉnh thoảng lỗi, hiếm khi treo. Nhà cung cấp cho tối đa 10 request đồng thời; cả lô phải xong trong 4 giây. AI viết bản dưới, mô tả "an toàn vì máy chỉ có 10 core". Tìm lỗi, sửa.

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
1. Số core không giới hạn số virtual thread: 100 request lao vào cùng lúc, nhà cung cấp trả 429.
2. Không có hạn chót: một request treo là cả lô treo.
3. Một `get()` ném lỗi là mất toàn bộ kết quả.

Test: `fetchPrice` giả đếm số lời gọi đồng thời cao nhất (ra 100), một id treo vô hạn (hàm không trả về).

Sửa: `Semaphore(10)` quanh `fetchPrice`; `invokeAll(tasks, 4, SECONDS)` để huỷ task quá hạn; duyệt từng `Future`, gom lỗi vào một map `failures` thay vì ném ra ngoài.
::::

### Bài 2: Đọc sự cố

JDK 21, máy 10 core, vừa bật `spring.threads.virtual.enabled=true`. Throughput giảm từ 1.200 xuống 90 request/s, CPU 5%. JFR có hàng nghìn sự kiện `jdk.VirtualThreadPinned`, stack dừng trong `synchronized` của JDBC driver cũ. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** pinning. Driver chặn I/O bên trong `synchronized`, mỗi virtual thread giữ chặt một trong 10 carrier, nên chỉ khoảng 10 request chạy cùng lúc.
- **15 phút:** tắt cờ để Tomcat quay về pool platform thread; lưu bản ghi JFR.
- **Sửa gốc:** nâng lên JDK 25 (JEP 491) hoặc nâng driver; load test lại, kiểm `jdk.VirtualThreadPinned` chỉ còn ca native.
::::

## Tóm tắt

- Pool vượt `core` chỉ khi hàng đợi đầy; hàng đợi không giới hạn thì quá tải thành OOM.
- Số thread chặn bởi tài nguyên hẹp nhất phía sau, không chỉ số core.
- Virtual thread cho việc chờ I/O; không pool, giới hạn bằng `Semaphore`.
- JDK 24+ không ghim virtual thread trong `synchronized`; JDK 21–23 thì có.
- `ThreadLocal` trong pool: `remove()` trong `finally`.

Đọc thêm: [Phần 4: CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo).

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
