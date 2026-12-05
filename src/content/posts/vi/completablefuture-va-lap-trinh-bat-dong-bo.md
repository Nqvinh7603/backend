---
title: "CompletableFuture và lập trình bất đồng bộ trong Java"
description: "Gọi song song ba service cho đúng: chọn executor (bẫy common ForkJoinPool), thenApply/thenCompose/thenCombine/allOf/anyOf, unwrap CompletionException, timeout và giới hạn của cancel, mang MDC/SecurityContext, bẫy proxy của @Async, khi nào virtual thread gọn hơn, structured concurrency từ preview tới chính thức ở JDK 28; cách duyệt code bất đồng bộ do AI viết."
date: 2026-11-18
area: concurrency
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [completablefuture, async, forkjoinpool, spring-async, structured-concurrency]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · [2. Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock) · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread) · **4. CompletableFuture**

:::summary
```mermaid
flowchart LR
  R["Request"] --> E["Executor riêng hoặc virtual thread"]
  E --> A["supplyAsync A"]
  E --> B["supplyAsync B"]
  A --> J["allOf"]
  B --> J
  J --> T["orTimeout + fallback"]
```

- Gọi ba service song song thì chờ nhánh chậm nhất: 506 ms thay vì 1.013 ms gọi lần lượt.
- Luôn truyền executor: `supplyAsync(...)` thiếu executor chạy I/O trên common `ForkJoinPool`, 620 ms thay vì 103 ms.
- Lỗi bị gói trong `CompletionException`; `orTimeout` và `cancel(true)` không dừng việc bên dưới.
- MDC, `SecurityContext` không tự sang executor; `@Async` gọi trong cùng class thì chạy đồng bộ.
- Java 21+: virtual thread với code blocking gọn hơn và nhanh ngang.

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

## 1. Vấn đề

API dashboard gọi lần lượt profile (300 ms), orders (500 ms), points (200 ms): người dùng chờ 1.013 ms. Đổi sang `supplyAsync` thiếu executor thì còn 506 ms trên laptop, nhưng tải cao là cả JVM nghẽn trên common pool. Thêm `orTimeout` thì log ghi "timeout", còn thread vẫn treo chờ socket.

## 2. Ý chính

Gọi song song đổi "tổng thời gian" thành "**nhánh chậm nhất**", nhưng mỗi nhánh vẫn giữ một thread và một kết nối. Future chỉ là phiếu hẹn: xé phiếu không làm người làm dừng tay. Việc chỉ dừng khi I/O có timeout hoặc task tự kiểm tra cờ huỷ.

Trước khi fan-out, trả lời bốn câu: các nhánh có độc lập không, chạy trên thread nào, timeout đặt ở tầng nào, nhánh nào được phép thiếu (**degrade**). Timeout nhánh < timeout API < timeout người gọi.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Gọi lần lượt | nhánh sau cần kết quả nhánh trước, hoặc đã đủ nhanh | các nhánh độc lập và latency là vấn đề đo được |
| CF với executor riêng | API đã async (`HttpClient.sendAsync`), cần timeout từng bước | code mới trên Java 21+ chỉ cần "gọi ba chỗ rồi gộp" |
| Virtual thread + code blocking | code nghiệp vụ mới trên Java 21+ | tính toán nặng; downstream chưa giới hạn đồng thời |
| Structured concurrency | một nhánh lỗi thì phải huỷ thật các nhánh còn lại | JDK chưa có bản chính thức mà không chấp nhận preview |

## 3. Trong Java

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

Ngôn ngữ khác: Go dùng `errgroup.WithContext`, một goroutine lỗi thì `ctx` bị huỷ cho các goroutine khác; Node.js `Promise.all` báo lỗi ngay nhưng không tự huỷ promise khác, phải truyền `AbortController`.

::::deep[Ghép bước, exception, context và `@Async`]
- `thenApply`: đổi kết quả. `thenCompose`: bước sau trả CF khác (tránh `CF<CF<T>>`). `thenCombine`: gộp hai CF độc lập. `anyOf`: lấy cái xong trước.
- Lỗi trong chuỗi đến tay bạn dưới dạng `CompletionException` (hoặc `ExecutionException` với `get()`); lấy `getCause()` trước khi kiểm `instanceof`.
- `exceptionally(ex -> null)` cuối chuỗi nuốt mọi lỗi; đặt fallback ngay sau nhánh tuỳ chọn.
- MDC và `SecurityContext` gắn với thread: dùng `TaskDecorator` hoặc Context Propagation để mang sang executor.
- `@Async` chạy qua proxy: gọi `this.method()` trong cùng class là chạy đồng bộ. Trả `CompletableFuture<T>` thay vì `void` để lỗi không biến mất.
- Callback không có hậu tố `Async` có thể chạy trên thread đã hoàn thành CF trước đó, kể cả thread I/O.
::::

## 4. Làm việc với AI

**Giao cho AI:** khung fan-out kèm test giả lập độ trễ từng nhánh, hàm `unwrap` kèm test, chuyển chuỗi CF sang virtual thread rồi so số đo.

**Tự kiểm trong code AI viết:**

- [ ] Mọi `supplyAsync`, `runAsync`, `...Async` đều có executor; grep `Async(` không ra bản thiếu tham số.
- [ ] HTTP/JDBC client có connect và read timeout; `orTimeout` không phải tầng bảo vệ duy nhất.
- [ ] Không có `exceptionally(ex -> null)` cuối chuỗi; lỗi được unwrap trước khi kiểm loại.
- [ ] Executor có tên thread, hàng đợi có giới hạn và metric số thread bận.
- [ ] Log trong task async còn trace id; `@Async` không được gọi qua `this`.

## 5. Bài tập

### Bài 1: Duyệt dashboard "có timeout và degrade"

Yêu cầu: `profile` bắt buộc; `orders`, `points` tuỳ chọn, mỗi nhánh tối đa 800 ms, lỗi hay quá hạn thì trả rỗng và ghi tên vào `degraded`. Giả lập: `orders` treo 2 s, `points` ném 503. AI ghi "timeout 800 ms bảo vệ pool". Tìm hai lỗi, nêu test, sửa.

```java
var p  = CompletableFuture.supplyAsync(Exercise::profile);
var o  = CompletableFuture.supplyAsync(Exercise::orders)
        .orTimeout(800, TimeUnit.MILLISECONDS)
        .exceptionally(ex -> List.of());
var pt = CompletableFuture.supplyAsync(Exercise::points).exceptionally(ex -> 0);
return CompletableFuture.allOf(p, o, pt)
        .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.of())).join();
```

::::deep[Lời giải Bài 1]
- **Không truyền executor**: cả ba nhánh chạy trên common pool; `orders` treo 2 s giữ thread của common pool, tải cao là cả JVM nghẽn.
- **`orTimeout` chỉ giải phóng người chờ**: thread của `orders` vẫn treo tới 2 s, nên "bảo vệ pool" sai. Timeout 800 ms phải nằm ở read timeout của HTTP client.
- Thêm: `degraded` luôn rỗng, `profile` không có timeout.
- Test: giả lập `orders` treo, gọi 20 request song song, đo số thread bận của executor sau 1 s; khẳng định `degraded` chứa `orders`.
- Sửa như mục 3: executor riêng, client có read timeout 800 ms, fallback ghi `degraded`, `orTimeout` cho `profile`.
::::

### Bài 2: Chọn cách "lỗi một nhánh thì dừng sớm"

`allOf` chờ mọi nhánh, kể cả khi một nhánh đã lỗi. Cần `allOrFail`: một nhánh lỗi thì báo lỗi **ngay** và huỷ các nhánh còn lại. AI đưa hai phương án: (A) tự viết bằng `whenComplete` + `cancel(true)`; (B) `StructuredTaskScope`. Service chạy JDK 21. Chọn cái nào, điều kiện nào làm lựa chọn đổi?

::::deep[Lời giải Bài 2]
- JDK 21 không bật preview: chọn **A**, nhưng biết rằng `cancel(true)` trên CF không interrupt task, task chậm vẫn chạy hết. Muốn giải phóng thread thật, task phải có timeout ở tầng I/O.
- B huỷ thật bằng interrupt, nhưng trên JDK 21 là preview và API đã đổi giữa các bản. Chọn B khi lên bản JDK có structured concurrency chính thức.
- Nếu đã dùng virtual thread và code blocking, B gọn hơn nhiều: không cần `unwrap`, không cần tự nối `whenComplete`.
::::

## Tóm tắt

- Song song: thời gian ≈ nhánh chậm nhất, nếu các nhánh thật sự độc lập.
- Luôn truyền executor; không chạy I/O trên common pool.
- `orTimeout` và `cancel` không dừng việc bên dưới: timeout thật nằm ở client.
- Fallback ngay sau nhánh tuỳ chọn; unwrap `CompletionException`.
- Java 21+: virtual thread với code blocking thường gọn hơn chuỗi CF.

Đọc thêm: [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread).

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
