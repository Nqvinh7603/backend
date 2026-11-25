---
title: "CompletableFuture và lập trình bất đồng bộ trong Java"
description: "Future và CompletableFuture, chọn executor (bẫy common ForkJoinPool), thenApply/thenCompose/thenCombine/allOf/anyOf, xử lý exception và CompletionException, timeout, giới hạn của cancel, fan-out gọi nhiều service đo bằng JDK 21, mang MDC/SecurityContext, bẫy proxy của @Async, khi nào virtual thread đơn giản hơn, và structured concurrency."
date: 2026-11-18
area: concurrency
level: senior
kind: concept
series: backend-fundamentals
tags: [completablefuture, async, forkjoinpool, spring-async, structured-concurrency]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread) · **4. CompletableFuture**

API dashboard gọi ba service: gọi lần lượt thì người dùng chờ tổng, gọi song song thì chỉ chờ cái chậm nhất. Bài này làm việc đó bằng `CompletableFuture` cho đúng (executor, lỗi, timeout, trace id), và khi nào code blocking trên virtual thread gọn hơn. Nên đọc trước [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread); mọi số đo trong bài là từ JDK 21 trên máy 10 core của mình.

:::summary
- `CompletableFuture` (CF) nối bước, gộp nhánh, xử lý lỗi và timeout mà không chặn như `Future`.
- Bẫy số 1: `supplyAsync(...)` thiếu executor chạy I/O trên common `ForkJoinPool`: 620 ms thay vì 103 ms.
- `thenApply` đổi giá trị, `thenCompose` nối CF khác, `allOf` chờ mọi nhánh (không fail-fast).
- Lỗi bị gói trong `CompletionException` (`join()`) hoặc `ExecutionException` (`get()`): unwrap trước.
- `orTimeout` và `cancel(true)` không dừng việc bên dưới: timeout thật đặt ở HTTP/JDBC client.
- MDC, `SecurityContext` không tự sang executor: bọc bằng `TaskDecorator`; `@Async` tự gọi thì chạy đồng bộ.
- Java 21: virtual thread + code blocking dễ đọc hơn CF mà nhanh ngang (508 ms so với 506 ms).

**Hình dung:** CF là phiếu hẹn ở quầy giặt đồ. Bạn không đứng chờ, mà dặn trước "giặt xong thì ủi, ủi xong thì gửi về nhà", và ghi luôn "quá 2 giờ thì báo tôi".
:::

**Sơ đồ tóm tắt:**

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

## 1. Future và CompletableFuture

**Ý chính:** `Future` chỉ lấy kết quả bằng `get()` chặn; CF tự hoàn thành được (`complete`) và cho đăng ký bước tiếp theo (`thenApply`, `exceptionally`…).

| | `Future` (Java 5) | `CompletableFuture` (Java 8+) |
| --- | --- | --- |
| Lấy kết quả | `get()` chặn, có bản có timeout | `join()`/`get()` chặn, hoặc callback không chặn |
| Nối bước | không có | `thenApply`, `thenCompose`, `thenAccept`… |
| Lỗi | `ExecutionException` khi `get()` | `exceptionally`, `handle`, `whenComplete` |
| Timeout | chỉ ở `get(timeout)` | `orTimeout`, `completeOnTimeout` (Java 9) |
| `cancel(true)` | interrupt thread đang chạy | **không** interrupt, chỉ đánh dấu huỷ |

::::deep[Các phương thức hay dùng, nhóm theo việc]
`HttpClient.sendAsync` của JDK, `@Async` của Spring và `KafkaTemplate.send` (Spring Kafka 3) đều trả CF. CF cài đặt cả `Future` và `CompletionStage` ("một bước trong chuỗi"). Với `Future`, muốn gộp nhiều kết quả phải tự vòng lặp `get()`. `Future` thuần và `Callable` có ở [phần 1 của cụm thread](/posts/thread-va-concurrency-co-ban).

- **Bắt đầu:** `supplyAsync(supplier, executor)` (có kết quả), `runAsync(runnable, executor)` (không kết quả), `completedFuture(v)`, `failedFuture(ex)` (Java 9).
- **Đổi/tiêu thụ:** `thenApply(fn)`, `thenAccept(consumer)`, `thenRun(runnable)`.
- **Nối CF khác:** `thenCompose(fn -> CF)`.
- **Gộp:** `thenCombine(other, bifn)`, `allOf(cfs...)` (trả `CF<Void>`), `anyOf(cfs...)` (trả `CF<Object>`).
- **Lỗi:** `exceptionally(fn)`, `handle(bifn)`, `whenComplete(biconsumer)`, `exceptionallyCompose` (Java 12).
- **Thời gian:** `orTimeout`, `completeOnTimeout`, `CompletableFuture.delayedExecutor(...)` (Java 9).
- **Đọc trạng thái:** `isDone`, `isCompletedExceptionally`, `resultNow()`/`state()` (Java 19).

Mỗi `thenX` có ba dạng: `thenX(fn)`, `thenXAsync(fn)`, `thenXAsync(fn, executor)` (phần 2).
::::

## 2. Chạy trên executor nào

**Ý chính:** luôn truyền executor cho `supplyAsync`/`runAsync` và các bản `...Async`; mặc định là common `ForkJoinPool`: chung cả JVM, số core − 1 thread, dành cho tính toán chứ không cho chờ I/O.

Đo trên máy 10 core (`commonPool parallelism = 9`), 50 lệnh "gọi I/O" mỗi lệnh `sleep(100)`:

| Executor | Thời gian (2 lần chạy) | Vì sao |
| --- | --- | --- |
| common `ForkJoinPool` (9 thread) | 620 ms, 622 ms | 50 / 9 ≈ 6 lượt × 100 ms |
| `newFixedThreadPool(16)` | 411 ms, 409 ms | 50 / 16 ≈ 4 lượt |
| virtual thread mỗi task | 103 ms, 105 ms | 50 lệnh chờ cùng lúc |

:::pitfall[`supplyAsync` không truyền executor chạy I/O blocking trên common pool]{level=mid}
`CompletableFuture.supplyAsync(() -> restClient.get()...)` giữ thread của common pool suốt lúc chờ mạng; tải tăng là mọi CF và parallel stream trong JVM cùng nghẽn. Sửa: executor riêng có giới hạn (hoặc virtual thread executor trên Java 21) kèm metric cho hàng đợi.
:::

::::deep[Callback chạy trên thread nào, và vì sao đó là vấn đề]
- Parallel stream và nhiều thư viện cũng dùng common pool, nên một lời gọi chặn ở đó làm mọi thứ xếp hàng. Đặt tên thread để đọc được thread dump.
- `thenApply(fn)` (không `Async`) chạy trên thread vừa hoàn thành bước trước, hoặc ngay trên thread gọi nếu CF đã xong rồi. `thenApplyAsync(fn)` không truyền executor thì về common pool: trong thí nghiệm, bước này chạy trên `ForkJoinPool.commonPool-worker-1` dù bước trước chạy trên executor riêng.
- Với HTTP client bất đồng bộ (JDK `HttpClient`, Netty), thread hoàn thành CF là thread I/O của client. Làm việc nặng trong `thenApply` ở đó là chặn event loop của client.
- Callback không `Async` có thể chạy trên thread của **request gọi** nếu CF đã xong, nên thời gian chạy và ThreadLocal phụ thuộc vào thời điểm, khó tái hiện.
- Quy tắc thực dụng: bước nhẹ (map DTO) dùng `thenApply`; bước nặng hoặc blocking dùng `thenApplyAsync(fn, executor)` với executor tường minh.
- Common pool có `parallelism = số core − 1`. Nếu số này < 2 (container 1 CPU), CF dùng **một thread mới cho mỗi task** thay vì pool: không còn nghẽn nhưng mất giới hạn. Đặt bằng `-Djava.util.concurrent.ForkJoinPool.common.parallelism=N` chỉ là vá tạm, không thay được executor riêng.
::::

## 3. Ghép các bước: thenApply, thenCompose, thenCombine, allOf, anyOf

**Ý chính:** chọn theo hình dạng phụ thuộc.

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
Một nhánh ném lỗi ngay, nhánh kia chạy 400 ms: `allOf(...).join()` ném lỗi sau **400 ms**, không phải 0 ms. Muốn dừng sớm: Bài tập 2 hoặc structured concurrency (phần 8).
:::

::::deep[Bẫy kiểu trả về của thenApply và allOf]
- `thenApply` với hàm trả CF sẽ ra `CompletableFuture<CompletableFuture<T>>`, như `map` thay vì `flatMap` trong Stream.
- `allOf` trả `CF<Void>`: lấy kết quả bằng `join()` từng CF trong callback, lúc đó chúng đã xong nên `join()` không chặn.
- `allOf` chỉ hoàn thành khi **mọi** nhánh xong, kể cả khi một nhánh đã lỗi ngay từ đầu.
::::

## 4. Xử lý exception

**Ý chính:** lỗi bỏ qua các `thenX` phía sau, tới chỗ xử lý lỗi đầu tiên, thường bị gói trong `CompletionException`: unwrap `getCause()` trước khi xét loại.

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

## 5. Timeout và giới hạn của cancel

**Ý chính:** `orTimeout`, `completeOnTimeout` và `cancel(true)` **chỉ đổi trạng thái của CF**; task bên dưới vẫn chạy và vẫn giữ thread.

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

::::deep[Vì sao cancel không interrupt, và cách dừng thật]
- `orTimeout(d)` hoàn thành CF bằng `TimeoutException` sau `d`; `completeOnTimeout(v, d)` hoàn thành bằng giá trị mặc định. Đây là **timeout cho người chờ**, không cho tài nguyên.
- Code kiểu "timeout rồi `cancel(true)` cho chắc" tạo cảm giác an toàn giả.
- Javadoc của `CompletableFuture.cancel` ghi rõ tham số `mayInterruptIfRunning` "không có tác dụng", vì CF không điều khiển việc chạy bằng interrupt.
- Ví dụ: 16 lời gọi treo trên pool 16 thread thì CF đã timeout nhưng thread vẫn bận.
- Timeout bảo vệ tài nguyên: [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
- Muốn dừng thật: cờ huỷ trong task, `Future` từ `submit()`, hoặc structured concurrency.
::::

## 6. Fan-out gọi nhiều service và gộp kết quả

**Ý chính:** song song thì thời gian ≈ nhánh chậm nhất thay vì tổng; thiết kế thật cần executor có giới hạn, timeout từng nhánh, và chọn nhánh nào được phép thiếu (degrade).

Đo với ba "service" giả 300 ms, 500 ms, 200 ms:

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

| Quyết định | Ví dụ |
| --- | --- |
| Nhánh bắt buộc hay tuỳ chọn | Thiếu profile: lỗi; thiếu điểm thưởng: 0 kèm cờ `degraded` |
| Ngân sách thời gian | Timeout nhánh < timeout API < timeout người gọi |
| Sức chứa phía sau | 200 req/s × 3 nhánh = 600 lời gọi/s: bulkhead, [pool của HTTP client](/posts/connection-pool-hikaricp) đủ lớn |

::::deep[Trade-off của fan-out và bulkhead]
:::tradeoff[Fan-out song song: nhanh hơn nhưng nhân tải và nhân cách hỏng]{level=senior}
Latency giảm từ tổng xuống max, nhưng tải dồn lên downstream cùng lúc, p99 bị kéo theo nhánh chậm nhất, và có nhiều cách thất bại một phần hơn. Chỉ fan-out khi các nhánh thực sự độc lập và latency là vấn đề đo được.
:::

- Bulkhead (giới hạn riêng mỗi downstream) để một service chậm không ăn hết thread của các nhánh khác.
- Nếu một API gọi 10 service, xem lại ranh giới service hoặc dùng dữ liệu tổng hợp sẵn ([ranh giới microservice](/posts/microservices-ranh-gioi-service)).
::::

## 7. Context propagation và `@Async` của Spring

**Ý chính:** MDC (trace id), `SecurityContext` (user) và transaction nằm trong `ThreadLocal` của thread request; muốn sang executor phải bọc executor.

Đo: đặt `MDC = "trace-abc"` ở thread gọi, rồi `runAsync`:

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

`@Async` là proxy, chỉ có tác dụng khi gọi từ ngoài bean:

| Bẫy `@Async` (cần `@EnableAsync`) | Hậu quả |
| --- | --- |
| Gọi trong cùng class (`this.sendMail()`) | Chạy **đồng bộ**, không báo gì; như `@Transactional` ([proxy trong Spring](/posts/ioc-va-dependency-injection)) |
| Method `private`, `final`, hoặc object tự `new` | Proxy không chặn được |
| Trả `void` | Lỗi chỉ vào `AsyncUncaughtExceptionHandler`; nên trả `CompletableFuture<T>` |
| Transaction của người gọi | **Không** đi theo; method async là transaction mới |

::::deep[Context có sẵn, executor mặc định và cách bắt lỗi `@Async` tự gọi]
| Context | Có sẵn |
| --- | --- |
| `SecurityContext` | `DelegatingSecurityContextAsyncTaskExecutor` |
| Trace OpenTelemetry | `Context.taskWrapping(executor)` (mục "Context bị mất ở đâu" trong [distributed tracing](/posts/distributed-tracing-opentelemetry)) |
| Nhiều loại cùng lúc | Micrometer Context Propagation, một `ContextSnapshot` |

:::pitfall[`@Async` gọi từ chính class của nó chạy đồng bộ]{level=mid}
`OrderService.place()` gọi `this.notifyAsync()`: log vẫn in, nhưng API chậm thêm đúng thời gian gửi mail, và thread name là thread của Tomcat. Lý do: lời gọi nội bộ đi thẳng vào object, không qua proxy. Sửa: tách method sang bean khác rồi inject, hoặc dùng executor trực tiếp. Kiểm tra nhanh: log `Thread.currentThread().getName()` trong method async.
:::

- `@Async` trả `void`: lỗi vào `AsyncUncaughtExceptionHandler` (mặc định log); trả `CompletableFuture<T>` để người gọi xử lý.
- `@Transactional` trên method async là transaction mới, không thấy dữ liệu chưa commit của người gọi.
- Spring Boot tự tạo `applicationTaskExecutor` (`ThreadPoolTaskExecutor`, mặc định 8 thread core, hàng đợi không giới hạn, chỉnh bằng `spring.task.execution.*`). Đặt `queue-capacity` để quá tải hiện ra thành reject thay vì phình bộ nhớ.
- Bật `spring.threads.virtual.enabled=true` (Boot 3.2+) thì dùng virtual thread.
- Không có Spring Boot và không khai báo executor: Spring dùng `SimpleAsyncTaskExecutor`, tạo thread mới cho mỗi lần gọi, không giới hạn.
::::

## 8. Virtual thread, code blocking và structured concurrency

**Ý chính:** trên Java 21, mỗi nhánh một virtual thread với code blocking và `try/catch` thường gọn hơn chuỗi CF mà nhanh ngang.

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

**Structured concurrency** (preview, JEP 453 ở JDK 21): một task con lỗi thì các task khác bị **huỷ thật** (interrupt), thứ `allOf` thiếu. Đo với `ShutdownOnFailure`, nhánh `points` lỗi ở 100 ms:

```text
ok profile,orders,points sau 504 ms
  profile bị huỷ (interrupted)
  orders bị huỷ (interrupted)
lỗi: points down sau 102 ms
```

::::deep[Vì sao virtual thread dễ hơn CF]
CF ra đời khi thread đắt nên phải "không chặn"; trên Java 21 thread ảo rẻ, và nhanh ngang CF (508 so với 506 ms). Trade-off của CF: callback lồng nhau, stack trace đứt, lỗi bị gói, context phải tự mang; CF cũng hợp khi cần ghép theo từng bước. Code blocking đọc như code tuần tự: debug và stack trace bình thường, exception là exception thường, ThreadLocal trong cùng thread vẫn đúng. Cấu hình virtual thread, pinning và giới hạn bằng semaphore có ở [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread). Mặc định của mình: virtual thread + blocking cho code nghiệp vụ; CF ở rìa, nơi thư viện trả CF.
::::

::::deep[Code StructuredTaskScope trên JDK 21 và tình trạng API]
Scope gom các task con lại và chỉ đóng khi mọi task con xong.

```java
// java --enable-preview --source 21 Scope.java
try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
    var p  = scope.fork(() -> call("profile", 300, false));
    var o  = scope.fork(() -> call("orders", 500, false));
    var pt = scope.fork(() -> call("points", 100, true));   // ném lỗi
    scope.join().throwIfFailed();                            // ExecutionException, các nhánh khác bị interrupt
    return new Dashboard(p.get(), o.get(), pt.get());
}
```
- API vẫn là preview và đã đổi hình dạng ở JDK 25 (JEP 505: `StructuredTaskScope.open()` với `Joiner`, bỏ các lớp con `ShutdownOnFailure`/`ShutdownOnSuccess`). Không nên dùng trong code production cần ổn định qua nhiều bản JDK.
- Đi kèm là `ScopedValue` (preview ở JDK 21, chính thức ở JDK 25, JEP 506): giá trị bất biến gắn với một scope, được task con thừa hưởng. Đây là hướng thay ThreadLocal cho context như user hay trace id.
::::

## Bài tập

### Bài 1: Dashboard có timeout và degrade

**Đề:** API dashboard gọi `profile` (bắt buộc), `orders` và `points` (tuỳ chọn). Mỗi nhánh tối đa 800 ms. Nhánh tuỳ chọn lỗi hoặc quá hạn thì trả giá trị rỗng và ghi tên nhánh vào danh sách `degraded`. Giả lập: `profile` 300 ms, `orders` treo 2 s, `points` ném lỗi 503.

### Bài 2: `allOf` dừng sớm

**Đề:** viết `allOrFail(List<CF<T>>)`: thành công thì trả `List<T>`, có một nhánh lỗi thì báo lỗi **ngay** và huỷ các nhánh còn lại.

::::deep[Lời giải Bài 1 và Bài 2 (đã chạy trên JDK 21)]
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

Kết quả (chạy trên virtual thread executor):

```text
Bài 1: Dashboard[profile=vinh, orders=[], points=0, degraded=[points:points 503, orders:TimeoutException]] sau 817 ms
Bài 2: fail sau 106 ms: boom, slow.isCancelled=true
```

Ghi chú:

- Bài 1 mất ~810 ms vì chờ timeout của `orders`. Thread của `orders` vẫn treo tới 2 s sau đó (phần 5), nên ở code thật timeout 800 ms phải nằm ở read timeout của HTTP client.
- Bài 2, lần viết đầu mình huỷ trong callback mà không có cờ `failed`: `cancel` kích hoạt lại chính callback đó với `CancellationException`, và người gọi nhận `CancellationException` thay vì lỗi gốc. Cờ `compareAndSet` sửa cả hai: chỉ lỗi đầu tiên được xử lý, và huỷ xảy ra trước khi người gọi được đánh thức.
- `slow.isCancelled=true` nhưng task `slow` vẫn ngủ đủ 1 s: lại là giới hạn của `cancel` trên CF. Muốn interrupt thật, dùng structured concurrency.
::::

## Ghi nhớ

- [ ] I/O luôn chạy trên executor riêng; giải thích được 620 ms so với 103 ms.
- [ ] Chọn `thenApply`/`thenCompose`/`thenCombine`/`allOf`/`anyOf` theo hình dạng phụ thuộc.
- [ ] Unwrap `CompletionException` trước khi xét loại lỗi.
- [ ] `orTimeout` và `cancel(true)` không giải phóng thread; timeout thật ở HTTP/JDBC client.
- [ ] Mang MDC/`SecurityContext` sang executor; nhận ra `@Async` bị gọi nội bộ.
- [ ] Java 21: mặc định virtual thread + blocking; CF ở rìa, nơi thư viện trả CF.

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

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
