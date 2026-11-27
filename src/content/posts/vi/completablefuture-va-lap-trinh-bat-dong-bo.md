---
title: "CompletableFuture và lập trình bất đồng bộ trong Java"
description: "Gọi song song ba service cho đúng: chọn executor (bẫy common ForkJoinPool), thenApply/thenCompose/thenCombine/allOf/anyOf, unwrap CompletionException, timeout và giới hạn của cancel, mang MDC/SecurityContext, bẫy proxy của @Async, khi nào virtual thread gọn hơn, structured concurrency từ preview tới chính thức ở JDK 28; cách duyệt code bất đồng bộ do AI viết."
date: 2026-11-18
area: concurrency
level: senior
kind: concept
series: backend-fundamentals
tags: [completablefuture, async, forkjoinpool, spring-async, structured-concurrency]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread) · **4. CompletableFuture**

:::summary
```mermaid
flowchart LR
  R[Request] --> E["Executor riêng hoặc virtual thread"]
  E --> A[supplyAsync A]
  E --> B[supplyAsync B]
  E --> C[supplyAsync C]
  A --> J["allOf / thenCombine"]
  B --> J
  C --> J
  J --> T["orTimeout + exceptionally"]
  T --> O["Kết quả hoặc fallback"]
  X["Bẫy: commonPool, mất MDC, cancel không dừng task"] -.-> E
```

- Gọi ba service song song thì chờ nhánh chậm nhất: 506 ms thay vì 1.013 ms gọi lần lượt.
- Luôn truyền executor: `supplyAsync(...)` thiếu executor chạy I/O trên common `ForkJoinPool`, 620 ms thay vì 103 ms.
- Lỗi bị gói trong `CompletionException`; `orTimeout` và `cancel(true)` không dừng việc bên dưới.
- MDC, `SecurityContext` không tự sang executor; `@Async` gọi trong cùng class thì chạy đồng bộ.
- Java 21+: virtual thread với code blocking gọn hơn và nhanh ngang; structured concurrency chính thức ở JDK 28.

**Đọc tiếp nếu:** API của bạn gọi nhiều service rồi gộp kết quả, hoặc bạn sắp duyệt code AI viết có `supplyAsync`, `allOf` hay `@Async`.
:::

::::sheet
### Future và CompletableFuture
`Future` chỉ lấy kết quả bằng `get()` chặn. **`CompletableFuture`** (CF) cho đăng ký bước tiếp theo, gộp nhiều kết quả, xử lý lỗi và timeout **mà không chặn**.

| | `Future` | `CompletableFuture` |
| --- | --- | --- |
| Nối bước | Không có | `thenApply`, `thenCompose` |
| Lỗi | `get()` ném lỗi | `exceptionally`, `handle` |
| `cancel(true)` | Interrupt thread | Không interrupt |

### Luôn truyền executor
`supplyAsync` không truyền executor chạy trên **common `ForkJoinPool`**: số core − 1 thread, dùng chung cả JVM. I/O blocking ở đó là nghẽn.

| 50 lệnh I/O 100 ms | Thời gian |
| --- | --- |
| common pool (9 thread) | 620 ms |
| `newFixedThreadPool(16)` | 411 ms |
| Virtual thread mỗi task | 103 ms |

### Ghép các bước
Chọn theo hình dạng phụ thuộc. Gọi ba service song song thì chỉ chờ **cái chậm nhất** (506 ms thay vì 1.013 ms).

```java
user.thenApply(User::email);        // map
user.thenCompose(u ->               // flatMap
    supplyAsync(() -> orders.of(u), io));
user.thenCombine(points, View::new); // 2 nhánh
allOf(a, b, c).thenApply(v ->
    merge(a.join(), b.join(), c.join()));
anyOf(primary, replica);   // nhánh xong đầu
```

### Lỗi và timeout
Lỗi bỏ qua các bước sau, đi tới chỗ xử lý lỗi đầu tiên, gói trong **`CompletionException`**. `orTimeout` chỉ đổi trạng thái CF, **task bên dưới vẫn chạy**.

```mermaid
flowchart TD
  A["Bước lỗi"] --> B["Bỏ qua các thenX"]
  B --> C["exceptionally / handle"]
  C --> D["Unwrap getCause rồi xét loại"]
  T["orTimeout, cancel"] -.->|thread vẫn bận| E["Timeout thật ở HTTP, JDBC client"]
```

### Context và virtual thread
MDC, `SecurityContext` nằm trong `ThreadLocal`, không tự sang thread khác: **bọc executor** bằng `TaskDecorator`. Trên Java 21, virtual thread với code blocking thường dễ đọc hơn mà nhanh ngang.

- `@Async` gọi trong cùng class: chạy đồng bộ
- `@Async` trả `CompletableFuture<T>` để người gọi xử lý lỗi
- Virtual thread + blocking: 508 ms, CF: 506 ms
- Structured concurrency: một task lỗi thì huỷ thật các task khác

### Ghi nhớ
- `thenApply` với hàm trả CF ra `CF<CF<T>>`.
- `allOf` không fail-fast: chờ mọi nhánh xong.
- `whenComplete` chỉ nhìn, lỗi vẫn đi tiếp.
- Fan-out cần bulkhead và timeout từng nhánh.
### Điểm phỏng vấn
- `thenApply` khác `thenCompose`? → thenApply đổi giá trị, thenCompose nối CF khác.
- `cancel(true)` có dừng task? → Không, CF chỉ đánh dấu huỷ, task vẫn chạy.
- CF hay virtual thread? → Java 21: virtual thread + blocking; CF ở rìa thư viện.
### Lỗi thường gặp
- `supplyAsync` gọi I/O trên common pool: cả JVM nghẽn.
- `exceptionally(ex -> null)` cuối chuỗi: nuốt cả bug `NullPointerException`.
- Một bước `...Async` quên executor: MDC mất trace id.
::::

## 1. Vấn đề thật

API dashboard gọi lần lượt profile (300 ms), orders (500 ms), points (200 ms): người dùng chờ 1.013 ms. Đổi sang `supplyAsync` thiếu executor thì còn 506 ms trên laptop, nhưng tải cao là cả JVM nghẽn trên common pool. Thêm `orTimeout` thì log ghi "timeout", còn thread vẫn treo chờ socket.

## 2. Vì sao xảy ra

**Ý chính:** gọi song song đổi "tổng thời gian" thành "nhánh chậm nhất", nhưng mỗi nhánh vẫn giữ một thread và một kết nối. Future chỉ là phiếu hẹn: xé phiếu không làm người làm dừng tay.

Hình dung CF là phiếu hẹn ở quầy giặt đồ. Bạn không đứng chờ, mà dặn trước "giặt xong thì ủi, ủi xong thì gửi về nhà", và ghi luôn "quá 2 giờ thì báo tôi". Quá giờ thì bạn được báo, còn máy giặt vẫn chạy.

```mermaid
sequenceDiagram
  participant API as Dashboard API
  participant P as profile (300 ms)
  participant O as orders (500 ms)
  participant S as points (200 ms)
  API->>P: supplyAsync
  API->>O: supplyAsync
  API->>S: supplyAsync
  S-->>API: 200 ms
  P-->>API: 300 ms
  O-->>API: 500 ms
  Note over API: allOf xong ở ~506 ms, gộp kết quả
```

| Câu hỏi | Câu trả lời, ngôn ngữ nào cũng vậy |
| --- | --- |
| Song song nhanh hơn bao nhiêu | Thời gian ≈ nhánh chậm nhất, nếu các nhánh thật sự độc lập |
| Trong lúc chờ, ai bị giữ | Một thread (hoặc một kết nối); pool dùng chung cạn thì mọi việc khác xếp hàng |
| Huỷ future có dừng việc không | Không; việc chỉ dừng khi tự kiểm tra cờ huỷ, hoặc I/O có timeout |

## 3. Mô hình tư duy

**Ý chính:** trước khi fan-out, trả lời bốn câu: các nhánh có độc lập không, chạy trên thread nào, timeout đặt ở tầng nào, nhánh nào được phép thiếu (degrade).

| Quyết định | Ví dụ |
| --- | --- |
| Nhánh bắt buộc hay tuỳ chọn | Thiếu profile: lỗi; thiếu điểm thưởng: 0 kèm cờ `degraded` |
| Ngân sách thời gian | Timeout nhánh < timeout API < timeout người gọi |
| Sức chứa phía sau | 200 req/s × 3 nhánh = 600 lời gọi/s: bulkhead, [pool của HTTP client](/posts/connection-pool-hikaricp) đủ lớn |

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Gọi lần lượt | Nhánh sau cần kết quả nhánh trước, hoặc tổng đã đủ nhanh | Các nhánh độc lập và latency là vấn đề đo được |
| CF với executor riêng | API đã async (`HttpClient.sendAsync`, `KafkaTemplate.send`), cần timeout từng bước, còn Java 17 | Code nghiệp vụ mới trên Java 21+ mà chỉ cần "gọi ba chỗ rồi gộp" |
| Virtual thread + code blocking | Code nghiệp vụ mới trên Java 21+ | Việc tính toán nặng; downstream chưa giới hạn đồng thời |
| Structured concurrency | Một nhánh lỗi thì phải huỷ thật các nhánh còn lại; JDK 28 trở lên | JDK 21–27 mà không chấp nhận `--enable-preview` |
| Reactive (WebFlux/Reactor) | Cả stack đã reactive, cần back-pressure | Trộn với code blocking |

## 4. Trong Java

**Ý chính:** truyền executor cho mọi bước `...Async`, gộp bằng `allOf`, đặt fallback ngay sau nhánh tuỳ chọn, và để timeout thật nằm ở HTTP client.

```java
// io: executor riêng (pool có giới hạn hoặc virtual thread), không phải common pool
List<String> degraded = Collections.synchronizedList(new ArrayList<>());

var p = CompletableFuture.supplyAsync(() -> profileClient.get(id), io);   // bắt buộc
var o = CompletableFuture.supplyAsync(() -> orderClient.of(id), io)       // client có read timeout
        .exceptionally(ex -> { degraded.add("orders"); return List.of(); });
var pt = CompletableFuture.supplyAsync(() -> pointsClient.of(id), io)
        .exceptionally(ex -> { degraded.add("points"); return 0; });

return CompletableFuture.allOf(p, o, pt)
        .orTimeout(1, TimeUnit.SECONDS)        // giải phóng người chờ, không dừng task
        .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.copyOf(degraded)))
        .join();                               // lỗi bị gói: unwrap(ex) trước khi xét loại
```

Ngôn ngữ khác: Go dùng `errgroup.WithContext`, một goroutine lỗi thì `ctx` bị huỷ cho các goroutine còn lại; C# dùng `Task.WhenAll` kèm `CancellationToken`. Node.js có `Promise.all`: báo lỗi ngay nhưng không tự huỷ các promise khác, phải truyền `AbortController`. Số đo dưới đây từ JDK 21 trên máy 10 core của mình; nên đọc trước [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread).

::::deep[Future và CompletableFuture: bảng so sánh và các phương thức hay dùng]
`Future` chỉ lấy kết quả bằng `get()` chặn; CF tự hoàn thành được (`complete`) và cho đăng ký bước tiếp theo (`thenApply`, `exceptionally`…).

| | `Future` (Java 5) | `CompletableFuture` (Java 8+) |
| --- | --- | --- |
| Lấy kết quả | `get()` chặn, có bản có timeout | `join()`/`get()` chặn, hoặc callback không chặn |
| Nối bước | không có | `thenApply`, `thenCompose`, `thenAccept`… |
| Lỗi | `ExecutionException` khi `get()` | `exceptionally`, `handle`, `whenComplete` |
| Timeout | chỉ ở `get(timeout)` | `orTimeout`, `completeOnTimeout` (Java 9) |
| `cancel(true)` | interrupt thread đang chạy | **không** interrupt, chỉ đánh dấu huỷ |

`HttpClient.sendAsync` của JDK, `@Async` của Spring và `KafkaTemplate.send` (Spring Kafka 3) đều trả CF. CF cài đặt cả `Future` và `CompletionStage` ("một bước trong chuỗi"). Với `Future`, muốn gộp nhiều kết quả phải tự vòng lặp `get()`. `Future` thuần và `Callable` có ở [phần 1 của cụm thread](/posts/thread-va-concurrency-co-ban).

- **Bắt đầu:** `supplyAsync(supplier, executor)` (có kết quả), `runAsync(runnable, executor)` (không kết quả), `completedFuture(v)`, `failedFuture(ex)` (Java 9).
- **Đổi/tiêu thụ:** `thenApply(fn)`, `thenAccept(consumer)`, `thenRun(runnable)`.
- **Nối CF khác:** `thenCompose(fn -> CF)`.
- **Gộp:** `thenCombine(other, bifn)`, `allOf(cfs...)` (trả `CF<Void>`), `anyOf(cfs...)` (trả `CF<Object>`).
- **Lỗi:** `exceptionally(fn)`, `handle(bifn)`, `whenComplete(biconsumer)`, `exceptionallyCompose` (Java 12).
- **Thời gian:** `orTimeout`, `completeOnTimeout`, `CompletableFuture.delayedExecutor(...)` (Java 9).
- **Đọc trạng thái:** `isDone`, `isCompletedExceptionally`, `resultNow()`/`state()` (Java 19).

Mỗi `thenX` có ba dạng: `thenX(fn)`, `thenXAsync(fn)`, `thenXAsync(fn, executor)` (fold tiếp theo).
::::

::::deep[Chạy trên executor nào: số đo common pool và callback chạy ở đâu]
Luôn truyền executor cho `supplyAsync`/`runAsync` và các bản `...Async`; mặc định là common `ForkJoinPool`: chung cả JVM, số core − 1 thread, dành cho tính toán chứ không cho chờ I/O.

Đo trên máy 10 core (`commonPool parallelism = 9`), 50 lệnh "gọi I/O" mỗi lệnh `sleep(100)`:

| Executor | Thời gian (2 lần chạy) | Vì sao |
| --- | --- | --- |
| common `ForkJoinPool` (9 thread) | 620 ms, 622 ms | 50 / 9 ≈ 6 lượt × 100 ms |
| `newFixedThreadPool(16)` | 411 ms, 409 ms | 50 / 16 ≈ 4 lượt |
| virtual thread mỗi task | 103 ms, 105 ms | 50 lệnh chờ cùng lúc |

:::pitfall[`supplyAsync` không truyền executor chạy I/O blocking trên common pool]{level=mid}
`CompletableFuture.supplyAsync(() -> restClient.get()...)` giữ thread của common pool suốt lúc chờ mạng; tải tăng là mọi CF và parallel stream trong JVM cùng nghẽn. Sửa: executor riêng có giới hạn (hoặc virtual thread executor trên Java 21) kèm metric cho hàng đợi.
:::

- Parallel stream và nhiều thư viện cũng dùng common pool, nên một lời gọi chặn ở đó làm mọi thứ xếp hàng. Đặt tên thread để đọc được thread dump.
- `thenApply(fn)` (không `Async`) chạy trên thread vừa hoàn thành bước trước, hoặc ngay trên thread gọi nếu CF đã xong rồi. `thenApplyAsync(fn)` không truyền executor thì về common pool: trong thí nghiệm, bước này chạy trên `ForkJoinPool.commonPool-worker-1` dù bước trước chạy trên executor riêng.
- Với HTTP client bất đồng bộ (JDK `HttpClient`, Netty), thread hoàn thành CF là thread I/O của client. Làm việc nặng trong `thenApply` ở đó là chặn event loop của client.
- Callback không `Async` có thể chạy trên thread của **request gọi** nếu CF đã xong, nên thời gian chạy và ThreadLocal phụ thuộc vào thời điểm, khó tái hiện.
- Quy tắc thực dụng: bước nhẹ (map DTO) dùng `thenApply`; bước nặng hoặc blocking dùng `thenApplyAsync(fn, executor)` với executor tường minh.
- Common pool có `parallelism = số core − 1`. Nếu số này < 2 (container 1 CPU), CF dùng **một thread mới cho mỗi task** thay vì pool: không còn nghẽn nhưng mất giới hạn. Đặt bằng `-Djava.util.concurrent.ForkJoinPool.common.parallelism=N` chỉ là vá tạm, không thay được executor riêng.
::::

::::deep[Ghép các bước: thenApply, thenCompose, thenCombine, allOf, anyOf]
Chọn theo hình dạng phụ thuộc.

| Phụ thuộc | Dùng |
| --- | --- |
| Đổi giá trị của một bước | `thenApply` |
| Bước sau gọi async dựa trên kết quả trước | `thenCompose` |
| Hai nhánh độc lập | `thenCombine` |
| Nhiều nhánh độc lập | `allOf` |
| Nhánh xong đầu quyết định (thành công hay lỗi) | `anyOf` |

```java
CompletableFuture<User> user = supplyAsync(() -> userClient.get(id), io);

user.thenApply(User::email);                                  // map
user.thenCompose(u -> supplyAsync(() -> orderClient.of(u), io)); // flatMap, tránh CF<CF<...>>
user.thenCombine(pointsCf, (u, p) -> new View(u, p));          // hai nhánh độc lập
CompletableFuture.allOf(a, b, c).thenApply(v -> merge(a.join(), b.join(), c.join()));
CompletableFuture.anyOf(primary, replica);                     // CF<Object>, phải ép kiểu
```

:::til[`allOf` không fail-fast]{level=mid}
Một nhánh ném lỗi ngay, nhánh kia chạy 400 ms: `allOf(...).join()` ném lỗi sau **400 ms**, không phải 0 ms. Muốn dừng sớm: Bài 2 ở mục 6, hoặc structured concurrency (fold cuối mục 4).
:::

- `thenApply` với hàm trả CF sẽ ra `CompletableFuture<CompletableFuture<T>>`, như `map` thay vì `flatMap` trong Stream.
- `allOf` trả `CF<Void>`: lấy kết quả bằng `join()` từng CF trong callback, lúc đó chúng đã xong nên `join()` không chặn.
- `allOf` chỉ hoàn thành khi **mọi** nhánh xong, kể cả khi một nhánh đã lỗi ngay từ đầu.
::::

::::deep[Xử lý exception: CompletionException và unwrap]
Lỗi bỏ qua các `thenX` phía sau, tới chỗ xử lý lỗi đầu tiên, thường bị gói trong `CompletionException`: unwrap `getCause()` trước khi xét loại.

| Phương thức | Nhận gì | Trả gì | Dùng khi |
| --- | --- | --- | --- |
| `exceptionally(ex -> v)` | chỉ khi lỗi | giá trị thay thế | fallback |
| `handle((v, ex) -> r)` | cả hai trường hợp | giá trị mới | đổi cả kết quả lẫn lỗi thành một kiểu |
| `whenComplete((v, ex) -> {})` | cả hai | **giữ nguyên** kết quả/lỗi | log, metric, dọn dẹp |

Kết quả đo trên JDK 21:

```text
A1 join  -> CompletionException / cause IllegalStateException
A2 get   -> ExecutionException / cause IllegalStateException
B1 supplyAsync ném lỗi, exceptionally thấy        : CompletionException
B2 completeExceptionally(X), exceptionally thấy    : IllegalStateException
B3 completeExceptionally(X) rồi thenApply, thấy   : CompletionException
C1 handle -> fallback
C2 whenComplete vẫn ném tiếp: orders down
```

B1–B3: có gói hay không tuỳ lỗi sinh ra ở đâu ([exception trong Java](/posts/exception-trong-java)), nên đừng viết `if (ex instanceof TimeoutException)` mà `unwrap` trước:

```java
static Throwable unwrap(Throwable t) {
    while ((t instanceof CompletionException || t instanceof ExecutionException) && t.getCause() != null)
        t = t.getCause();
    return t;
}
```

:::pitfall[`whenComplete` không nuốt lỗi, `exceptionally` đặt sai chỗ thì nuốt quá nhiều]{level=mid}
`whenComplete` chỉ "nhìn": lỗi vẫn tới người gọi (C2). Còn `exceptionally(ex -> null)` cuối chuỗi biến cả bug `NullPointerException` thành `null` im lặng. Đặt fallback ngay sau lời gọi có thể lỗi, chỉ cho lỗi mong đợi, kèm log/metric.
:::
::::

::::deep[Timeout và giới hạn của cancel]
`orTimeout`, `completeOnTimeout` và `cancel(true)` **chỉ đổi trạng thái của CF**; task bên dưới vẫn chạy và vẫn giữ thread.

```text
D1 orTimeout -> TimeoutException sau 306 ms
D2 completeOnTimeout -> cached sau 305 ms
E1 cancel(true) = true, isCancelled = true
E2 task vẫn chạy xong? finished=true, interrupted=false
E3 Future từ executor.submit(): interrupted=true
```

| Cơ chế | Dừng việc thật? |
| --- | --- |
| `orTimeout` / `completeOnTimeout` | Không: chỉ giải phóng người chờ |
| `cancel(true)` trên CF | Không, chỉ đánh dấu huỷ |
| `Future` từ `executor.submit()` (`FutureTask`) | Có, interrupt (E3) |
| Read timeout HTTP client, query timeout JDBC | Có, bảo vệ tài nguyên |

:::pitfall[`cancel(true)` trên CompletableFuture không dừng việc đang chạy]{level=senior}
Bước sau nhận `CancellationException`, nhưng thread vẫn chờ socket: downstream treo thì pool cạn dần dù log ghi "timeout, cancelled". Luôn có timeout ở tầng I/O, và đo số thread bận của executor.
:::

- `orTimeout(d)` hoàn thành CF bằng `TimeoutException` sau `d`; `completeOnTimeout(v, d)` hoàn thành bằng giá trị mặc định. Đây là **timeout cho người chờ**, không cho tài nguyên.
- Code kiểu "timeout rồi `cancel(true)` cho chắc" tạo cảm giác an toàn giả.
- Javadoc của `CompletableFuture.cancel` ghi rõ tham số `mayInterruptIfRunning` "không có tác dụng", vì CF không điều khiển việc chạy bằng interrupt.
- Ví dụ: 16 lời gọi treo trên pool 16 thread thì CF đã timeout nhưng thread vẫn bận.
- Timeout bảo vệ tài nguyên: [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
- Muốn dừng thật: cờ huỷ trong task, `Future` từ `submit()`, hoặc structured concurrency.
::::

::::deep[Fan-out: số đo, code đầy đủ và trade-off]
Song song thì thời gian ≈ nhánh chậm nhất thay vì tổng; thiết kế thật cần executor có giới hạn, timeout từng nhánh, và chọn nhánh nào được phép thiếu. Đo với ba "service" giả 300 ms, 500 ms, 200 ms:

| Cách | Thời gian |
| --- | --- |
| Gọi lần lượt | 1013 ms, 1014 ms |
| CF `supplyAsync` + `allOf` trên pool 16 thread | 506 ms, 506 ms |
| Virtual thread + `Future.get()` (code blocking) | 512 ms, 508 ms |

```java
var pf  = CompletableFuture.supplyAsync(FanOut::profile, io);
var of  = CompletableFuture.supplyAsync(FanOut::orders, io);
var ptf = CompletableFuture.supplyAsync(FanOut::points, io);
Dashboard d = CompletableFuture.allOf(pf, of, ptf)
    .thenApply(v -> new Dashboard(pf.join(), of.join(), ptf.join()))
    .join();
```

:::tradeoff[Fan-out song song: nhanh hơn nhưng nhân tải và nhân cách hỏng]{level=senior}
Latency giảm từ tổng xuống max, nhưng tải dồn lên downstream cùng lúc, p99 bị kéo theo nhánh chậm nhất, và có nhiều cách thất bại một phần hơn. Chỉ fan-out khi các nhánh thực sự độc lập và latency là vấn đề đo được.
:::

- Bulkhead (giới hạn riêng mỗi downstream) để một service chậm không ăn hết thread của các nhánh khác.
- Nếu một API gọi 10 service, xem lại ranh giới service hoặc dùng dữ liệu tổng hợp sẵn ([ranh giới microservice](/posts/microservices-ranh-gioi-service)).
::::

::::deep[Context propagation và `@Async` của Spring]
MDC (trace id), `SecurityContext` (user) và transaction nằm trong `ThreadLocal` của thread request; muốn sang executor phải bọc executor. Đo: đặt `MDC = "trace-abc"` ở thread gọi, rồi `runAsync`:

```text
F1 không bọc   : traceId=null
F2 có bọc      : traceId=trace-abc
F3 thenApplyAsync không truyền executor -> ForkJoinPool.commonPool-worker-1 traceId=null
```

F3: chỉ một bước `...Async` quên executor là context rơi mất. Cách bọc:

```java
Executor ctxExec = task -> {
    Map<String, String> mdc = MDC.getCopyOfContextMap();     // chụp ở thread gọi
    io.execute(() -> {
        Map<String, String> old = MDC.getCopyOfContextMap();
        if (mdc != null) MDC.setContextMap(mdc); else MDC.clear();
        try { task.run(); } finally {                         // luôn trả lại như cũ
            if (old != null) MDC.setContextMap(old); else MDC.clear();
        }
    });
};
```

Trong Spring, logic này là một `TaskDecorator` gắn vào `ThreadPoolTaskExecutor`.

| Context | Có sẵn |
| --- | --- |
| `SecurityContext` | `DelegatingSecurityContextAsyncTaskExecutor` |
| Trace OpenTelemetry | `Context.taskWrapping(executor)` (mục "Context bị mất ở đâu" trong [distributed tracing](/posts/distributed-tracing-opentelemetry)) |
| Nhiều loại cùng lúc | Micrometer Context Propagation, một `ContextSnapshot` |

`@Async` là proxy, chỉ có tác dụng khi gọi từ ngoài bean:

| Bẫy `@Async` (cần `@EnableAsync`) | Hậu quả |
| --- | --- |
| Gọi trong cùng class (`this.sendMail()`) | Chạy **đồng bộ**, không báo gì; như `@Transactional` ([proxy trong Spring](/posts/ioc-va-dependency-injection)) |
| Method `private`, `final`, hoặc object tự `new` | Proxy không chặn được |
| Trả `void` | Lỗi chỉ vào `AsyncUncaughtExceptionHandler`; nên trả `CompletableFuture<T>` |
| Transaction của người gọi | **Không** đi theo; method async là transaction mới |

:::pitfall[`@Async` gọi từ chính class của nó chạy đồng bộ]{level=mid}
`OrderService.place()` gọi `this.notifyAsync()`: log vẫn in, nhưng API chậm thêm đúng thời gian gửi mail, và thread name là thread của Tomcat. Lý do: lời gọi nội bộ đi thẳng vào object, không qua proxy. Sửa: tách method sang bean khác rồi inject, hoặc dùng executor trực tiếp. Kiểm tra nhanh: log `Thread.currentThread().getName()` trong method async.
:::

- `@Async` trả `void`: lỗi vào `AsyncUncaughtExceptionHandler` (mặc định log); trả `CompletableFuture<T>` để người gọi xử lý.
- `@Transactional` trên method async là transaction mới, không thấy dữ liệu chưa commit của người gọi.
- Spring Boot tự tạo `applicationTaskExecutor` (`ThreadPoolTaskExecutor`, mặc định 8 thread core, hàng đợi không giới hạn, chỉnh bằng `spring.task.execution.*`). Đặt `queue-capacity` để quá tải hiện ra thành reject thay vì phình bộ nhớ.
- Bật `spring.threads.virtual.enabled=true` (Boot 3.2+) thì dùng virtual thread: bean này thành `SimpleAsyncTaskExecutor` chạy virtual thread.
- Không có Spring Boot và không khai báo executor: Spring dùng `SimpleAsyncTaskExecutor`, tạo thread mới cho mỗi lần gọi, không giới hạn.
::::

::::deep[Virtual thread và code blocking: vì sao thường gọn hơn CF]
Trên Java 21, mỗi nhánh một virtual thread với code blocking và `try/catch` thường gọn hơn chuỗi CF mà nhanh ngang.

```java
try (var vt = Executors.newVirtualThreadPerTaskExecutor()) {
    Future<Profile> p = vt.submit(() -> profileClient.get(id));   // blocking, có read timeout
    Future<Orders>  o = vt.submit(() -> orderClient.of(id));
    return new Dashboard(p.get(), o.get());                        // stack trace rõ ràng
}
```

| Cách | Hợp khi | Giá |
| --- | --- | --- |
| Virtual thread + blocking | Code nghiệp vụ mới trên Java 21 | Vẫn giới hạn đồng thời theo downstream |
| CF | API đã async (`HttpClient.sendAsync`, `KafkaTemplate.send`), cần timeout từng bước, còn Java 17 | Callback lồng, stack trace đứt, lỗi bị gói |
| Reactive (WebFlux/Reactor) | Cả stack đã reactive, cần back-pressure | Không trộn với code blocking |

CF ra đời khi thread đắt nên phải "không chặn"; trên Java 21 thread ảo rẻ, và nhanh ngang CF (508 so với 506 ms). Trade-off của CF: callback lồng nhau, stack trace đứt, lỗi bị gói, context phải tự mang; CF cũng hợp khi cần ghép theo từng bước. Code blocking đọc như code tuần tự: debug và stack trace bình thường, exception là exception thường, ThreadLocal trong cùng thread vẫn đúng. Cấu hình virtual thread, pinning và giới hạn bằng semaphore có ở [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread). Mặc định của mình: virtual thread + blocking cho code nghiệp vụ; CF ở rìa, nơi thư viện trả CF.
::::

::::deep[Structured concurrency: từ preview ở JDK 21 tới chính thức ở JDK 28]
**Structured concurrency** gom các task con vào một scope: một task con lỗi thì các task khác bị **huỷ thật** (interrupt), thứ `allOf` thiếu; scope chỉ đóng khi mọi task con đã xong.

| JDK | Trạng thái |
| --- | --- |
| 21–24 | Preview (JEP 453, 462, 480, 499), lớp con `ShutdownOnFailure`/`ShutdownOnSuccess` |
| 25 | Preview lần 5 (JEP 505): `StructuredTaskScope.open()` với `Joiner`, bỏ các lớp con trên |
| 26, 27 | Preview lần 6 (JEP 525) và 7 (JEP 533); JDK 27 đổi lại kiểu exception mà `join()` ném |
| 28 | Chính thức, không đổi API so với JDK 27 (JEP 543, đã integrate; JDK 28 dự kiến GA 2027-03-09) |

Đo trên JDK 21 với `ShutdownOnFailure`, nhánh `points` lỗi ở 100 ms:

```text
ok profile,orders,points sau 504 ms
  profile bị huỷ (interrupted)
  orders bị huỷ (interrupted)
lỗi: points down sau 102 ms
```

```java
// chỉ chạy trên JDK 21–24: java --enable-preview --source 21 Scope.java
try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
    var p  = scope.fork(() -> call("profile", 300, false));
    var o  = scope.fork(() -> call("orders", 500, false));
    var pt = scope.fork(() -> call("points", 100, true));   // ném lỗi
    scope.join().throwIfFailed();                            // ExecutionException, các nhánh khác bị interrupt
    return new Dashboard(p.get(), o.get(), pt.get());
}
```

Cùng ý trên JDK 25 trở đi (chưa đo lại trên JDK 28):

```java
try (var scope = StructuredTaskScope.open()) {   // mặc định: một nhánh lỗi thì huỷ các nhánh còn lại
    var p  = scope.fork(() -> call("profile", 300, false));
    var o  = scope.fork(() -> call("orders", 500, false));
    var pt = scope.fork(() -> call("points", 100, true));
    scope.join();                                  // ném lỗi của nhánh hỏng
    return new Dashboard(p.get(), o.get(), pt.get());
}
```

- Trên JDK 21–27 đây vẫn là preview: phải bật `--enable-preview` và chấp nhận API đổi giữa các bản. Không nên dùng trong code production cần ổn định qua nhiều bản JDK; từ JDK 28 mới dùng được như API thường.
- Đi kèm là `ScopedValue` (preview ở JDK 21, chính thức ở JDK 25, JEP 506): giá trị bất biến gắn với một scope, được task con thừa hưởng. Đây là hướng thay ThreadLocal cho context như user hay trace id.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết chuỗi CF chạy được và trông gọn; thứ nó hay bỏ sót là executor, tầng đặt timeout, và context đi theo thread.

**Giao cho AI:** viết khung fan-out và test giả lập độ trễ từng nhánh, viết `unwrap` kèm test, chuyển một chuỗi CF sang virtual thread rồi so số đo.

**Tự kiểm trong code AI viết:**

- [ ] Mọi `supplyAsync`, `runAsync` và `...Async` đều có executor; grep `Async(` không ra bản thiếu tham số.
- [ ] HTTP/JDBC client có connect và read timeout; `orTimeout` không phải tầng bảo vệ duy nhất.
- [ ] Không có `exceptionally(ex -> null)` cuối chuỗi; fallback nằm ngay sau nhánh tuỳ chọn.
- [ ] Lỗi được `unwrap` trước khi kiểm `instanceof`.
- [ ] Executor có tên thread, hàng đợi có giới hạn (`queue-capacity`) và metric số thread bận.
- [ ] Log trong task async còn trace id (`TaskDecorator` hoặc Context Propagation).
- [ ] `@Async` không được gọi qua `this`, và trả `CompletableFuture<T>` thay vì `void`.

**Prompt mẫu:**

```text
Đây là service dashboard gọi profile, orders, points bằng CompletableFuture (Java 21, Spring Boot).
1. Với mỗi supplyAsync/thenXAsync, chỉ ra nó chạy trên executor nào.
2. Nếu orders treo 2 giây ở 200 req/s, pool nào cạn trước và sau bao lâu?
3. Liệt kê chỗ lỗi bị nuốt hoặc chưa unwrap CompletionException.
4. Viết test JUnit giả lập orders treo, khẳng định API trả trong 900 ms và có degraded=[orders].
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** duyệt code AI viết, chọn giữa hai thiết kế, đọc log.

### Bài 1: Duyệt dashboard "có timeout và degrade" AI viết

Yêu cầu: `profile` bắt buộc; `orders`, `points` tuỳ chọn, mỗi nhánh tối đa 800 ms. Nhánh tuỳ chọn lỗi hoặc quá hạn thì trả giá trị rỗng và ghi tên nhánh vào danh sách `degraded`. Giả lập: `profile` 300 ms, `orders` treo 2 s, `points` ném lỗi 503. AI nộp code dưới đây: "timeout 800 ms bảo vệ pool". Tìm hai lỗi, nêu test, rồi sửa.

```java
var p  = CompletableFuture.supplyAsync(Exercise::profile);
var o  = CompletableFuture.supplyAsync(Exercise::orders)
        .orTimeout(800, TimeUnit.MILLISECONDS)
        .exceptionally(ex -> List.of());
var pt = CompletableFuture.supplyAsync(Exercise::points).exceptionally(ex -> 0);
return CompletableFuture.allOf(p, o, pt)
        .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.of())).join();
```

::::deep[Lời giải Bài 1 (đã chạy trên JDK 21)]
- Lỗi 1: không truyền executor, cả ba nhánh chạy trên common pool; `orders` treo 2 s giữ thread của common pool, tải cao là cả JVM nghẽn.
- Lỗi 2: `orTimeout` chỉ giải phóng người chờ. Thread của `orders` vẫn treo tới 2 s, nên câu "bảo vệ pool" sai; timeout 800 ms phải nằm ở read timeout của HTTP client. Ngoài ra `degraded` luôn rỗng và `profile` không có timeout.
- Test: giả lập `orders` treo, gọi 20 request song song, đo số thread bận của executor sau 1 s; và khẳng định `degraded` chứa `orders`.

```java
static Dashboard load(Executor io) {
    List<String> degraded = Collections.synchronizedList(new ArrayList<>());
    var p = CompletableFuture.supplyAsync(Exercise::profile, io)
            .orTimeout(800, TimeUnit.MILLISECONDS);                  // bắt buộc: lỗi thì cả request lỗi
    var o = CompletableFuture.supplyAsync(Exercise::orders, io)
            .orTimeout(800, TimeUnit.MILLISECONDS)
            .exceptionally(ex -> { degraded.add("orders:" + unwrap(ex).getClass().getSimpleName()); return List.of(); });
    var pt = CompletableFuture.supplyAsync(Exercise::points, io)
            .exceptionally(ex -> { degraded.add("points:" + unwrap(ex).getMessage()); return 0; });
    return CompletableFuture.allOf(p, o, pt)
            .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.copyOf(degraded)))
            .join();
}
```

Kết quả (chạy trên virtual thread executor):

```text
Bài 1: Dashboard[profile=vinh, orders=[], points=0, degraded=[points:points 503, orders:TimeoutException]] sau 817 ms
```

Bài 1 mất ~810 ms vì chờ timeout của `orders`. Thread của `orders` vẫn treo tới 2 s sau đó (fold "Timeout và giới hạn của cancel"), nên ở code thật timeout 800 ms phải nằm ở read timeout của HTTP client.
::::

### Bài 2: Chọn giữa hai cách "lỗi một nhánh thì dừng sớm"

`allOf` chờ mọi nhánh, kể cả khi một nhánh đã lỗi. Cần `allOrFail(List<CF<T>>)`: thành công thì trả `List<T>`, có một nhánh lỗi thì báo lỗi **ngay** và huỷ các nhánh còn lại. AI đưa hai phương án: (A) tự viết bằng `whenComplete` + `cancel(true)`; (B) `StructuredTaskScope`. Service chạy JDK 21. Chọn cái nào, điều kiện nào làm lựa chọn đổi?

::::deep[Lời giải Bài 2 (đã chạy trên JDK 21)]
- Trên JDK 21 mà không bật preview: chọn A, nhưng biết rằng `cancel(true)` trên CF không interrupt task, nên task chậm vẫn chạy hết. Muốn giải phóng thread thật, task phải có timeout ở tầng I/O.
- B huỷ thật bằng interrupt, nhưng trên JDK 21–27 là preview và API đã đổi ở JDK 25; chỉ chọn B khi lên JDK 28, nơi API thành chính thức.

```java
static <T> CompletableFuture<List<T>> allOrFail(List<CompletableFuture<T>> cfs) {
    var result = new CompletableFuture<List<T>>();
    var failed = new AtomicBoolean();
    for (var cf : cfs) cf.whenComplete((v, ex) -> {
        if (ex == null || !failed.compareAndSet(false, true)) return;  // chỉ lỗi đầu tiên
        Throwable cause = unwrap(ex);
        cfs.forEach(c -> c.cancel(true));        // huỷ phần còn lại trước
        result.completeExceptionally(cause);     // rồi mới báo cho người gọi
    });
    CompletableFuture.allOf(cfs.toArray(CompletableFuture[]::new))
            .thenRun(() -> result.complete(cfs.stream().map(CompletableFuture::join).toList()));
    return result;
}
```

```text
Bài 2: fail sau 106 ms: boom, slow.isCancelled=true
```

- Lần viết đầu mình huỷ trong callback mà không có cờ `failed`: `cancel` kích hoạt lại chính callback đó với `CancellationException`, và người gọi nhận `CancellationException` thay vì lỗi gốc. Cờ `compareAndSet` sửa cả hai: chỉ lỗi đầu tiên được xử lý, và huỷ xảy ra trước khi người gọi được đánh thức.
- `slow.isCancelled=true` nhưng task `slow` vẫn ngủ đủ 1 s: lại là giới hạn của `cancel` trên CF. Muốn interrupt thật, dùng structured concurrency.
::::

### Bài 3: Đọc log một request

Sau khi chuyển gửi mail sang `@Async`, API đặt hàng lại chậm thêm 1,2 s, và một dòng log mất trace id:

```text
[http-nio-8080-exec-7] traceId=a1f3 OrderService - placing order 991
[http-nio-8080-exec-7] traceId=a1f3 OrderService - notifyAsync: sending mail
[ForkJoinPool.commonPool-worker-1] traceId= EnrichService - enrich order 991
```

Chẩn đoán hai lỗi và nêu cách sửa.

::::deep[Lời giải Bài 3]
- Dòng 2 chạy trên thread của Tomcat: `notifyAsync` được gọi qua `this`, không qua proxy, nên chạy đồng bộ và cộng thêm thời gian gửi mail. Sửa: tách sang bean khác rồi inject, hoặc nộp vào executor trực tiếp.
- Dòng 3 chạy trên `ForkJoinPool.commonPool-worker-1`: một bước `thenApplyAsync` quên executor (như F3), nên MDC rơi mất. Sửa: truyền executor đã bọc bằng `TaskDecorator`.
::::

## Ghi nhớ

- [ ] I/O luôn chạy trên executor riêng; giải thích được 620 ms so với 103 ms.
- [ ] Chọn `thenApply`/`thenCompose`/`thenCombine`/`allOf`/`anyOf` theo hình dạng phụ thuộc.
- [ ] Unwrap `CompletionException` trước khi xét loại lỗi.
- [ ] `orTimeout` và `cancel(true)` không giải phóng thread; timeout thật ở HTTP/JDBC client.
- [ ] Mang MDC/`SecurityContext` sang executor; nhận ra `@Async` bị gọi nội bộ.
- [ ] Java 21: mặc định virtual thread + blocking; CF ở rìa, nơi thư viện trả CF; structured concurrency khi lên JDK 28.
- [ ] Duyệt code bất đồng bộ AI viết theo checklist ở mục 5: executor, tầng timeout, context.

Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

::::deep[Tham khảo]
- [JEP 505: Structured Concurrency (Fifth Preview)](https://openjdk.org/jeps/505), [JEP 525](https://openjdk.org/jeps/525) (JDK 26), [JEP 533](https://openjdk.org/jeps/533) (JDK 27)
- [JEP 543: Structured Concurrency](https://openjdk.org/jeps/543): chính thức ở JDK 28; lịch JDK 28 ở [openjdk.org/projects/jdk/28](https://openjdk.org/projects/jdk/28/)
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506): chính thức ở JDK 25
- [Spring Boot: Task Execution and Scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html)
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| fan-out | /ˈfæn aʊt/ | toả ra gọi nhiều nơi cùng lúc | "The dashboard fans out to three services and merges the results." |
| common pool | /ˈkɑːmən puːl/ | pool dùng chung của JVM | "Blocking I/O on the common pool starves parallel streams too." |
| unwrap | /ʌnˈræp/ | bóc lớp bọc | "We unwrap the CompletionException before checking the cause." |
| fallback | /ˈfɔːlbæk/ | giá trị/đường dự phòng | "The points service is optional, so it has a fallback of zero." |
| degrade gracefully | /dɪˈɡreɪd ˈɡreɪsfəli/ | xuống cấp có kiểm soát | "If recommendations time out, the page degrades gracefully." |
| context propagation | /ˈkɑːntekst ˌprɑːpəˈɡeɪʃən/ | mang ngữ cảnh sang thread khác | "Context propagation is why our async logs still carry the trace id." |
| self-invocation | /self ˌɪnvəˈkeɪʃən/ | tự gọi trong cùng class | "Self-invocation bypasses the proxy, so @Async does nothing." |
| structured concurrency | /ˈstrʌktʃərd kənˈkɝːənsi/ | đồng thời có cấu trúc | "Structured concurrency cancels sibling tasks when one fails." |
