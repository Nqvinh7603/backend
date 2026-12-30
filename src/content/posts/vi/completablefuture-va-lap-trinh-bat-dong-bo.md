---
title: "CompletableFuture và lập trình bất đồng bộ trong Java"
description: "Ba lời gọi nối đuôi nhau mất hơn một giây, gọi song song còn một nửa, rồi tải lên cao thì cả JVM nghẽn. Nên chạy trên pool nào, vì sao timeout rồi mà thread vẫn bận, và khi nào viết bằng virtual thread gọn hơn CompletableFuture."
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
Gọi song song thì chỉ phải chờ nhánh chậm nhất, nhưng mỗi nhánh vẫn chiếm một thread. Luôn đưa executor của mình vào `supplyAsync`, và đặt timeout ở chính HTTP client, vì `orTimeout` chỉ làm người chờ thôi chờ. Code mới trên Java 21 trở lên thì virtual thread với code tuần tự thường dễ đọc hơn.
:::

::::sheet
### So sánh Future và CompletableFuture
Với `Future`, thread gọi `get()` phải đứng chờ kết quả. **`CompletableFuture`** (CF) cho nối bước tiếp theo và xử lý lỗi mà không chặn thread.

| | `Future` | `CompletableFuture` |
| --- | --- | --- |
| Nối bước | Không có | `thenApply`, `thenCompose` |
| Lỗi | `get()` ném lỗi | `exceptionally`, `handle` |
| `cancel(true)` | Interrupt thread | Không interrupt |

### Truyền executor riêng vào supplyAsync
Không truyền executor thì `supplyAsync` chạy trên **common pool** của cả JVM, chỉ có số core − 1 thread. I/O blocking ở đó làm chậm cả ứng dụng.

| 50 lệnh I/O 100 ms | Thời gian |
| --- | --- |
| common pool (9 thread) | 620 ms |
| `newFixedThreadPool(16)` | 411 ms |
| Virtual thread mỗi task | 103 ms |

### Ghép bước với thenApply, thenCompose, allOf
Chọn method theo kết quả mà bước sau cần. Gọi ba service song song mất 506 ms thay vì 1.013 ms.

```java
user.thenApply(User::email);        // map
user.thenCompose(u ->               // flatMap
    supplyAsync(() -> orders.of(u), io));
user.thenCombine(points, View::new); // 2 nhánh
allOf(a, b, c).thenApply(v ->
    merge(a.join(), b.join(), c.join()));
anyOf(primary, replica);   // nhánh xong đầu
```

### Xử lý lỗi và timeout của CompletableFuture
Khi một bước lỗi, các bước sau bị bỏ qua và lỗi được bọc trong **`CompletionException`**. `orTimeout` không dừng task đang chạy bên dưới.

```mermaid
flowchart TD
  A["Bước lỗi"] --> B["Bỏ qua các thenX"]
  B --> C["exceptionally / handle"]
  C --> D["Unwrap getCause rồi xét loại"]
  T["orTimeout, cancel"] -.->|thread vẫn bận| E["Timeout thật ở HTTP, JDBC client"]
```

### MDC, @Async và virtual thread
MDC và `SecurityContext` không tự sang thread khác, phải gắn **`TaskDecorator`** để chép. Từ Java 21, code tuần tự trên virtual thread dễ đọc hơn mà nhanh ngang.

- Gọi `@Async` từ cùng class thì nó chạy đồng bộ
- `@Async` nên trả `CompletableFuture<T>` để người gọi xử lý lỗi
- Virtual thread mất 508 ms, CF mất 506 ms
- Structured concurrency (preview ở JDK 27) dừng các task còn lại khi một task lỗi

### Ghi nhớ
- `thenApply` với hàm trả CF cho kết quả lồng `CF<CF<T>>`.
- `allOf` chờ mọi nhánh xong, kể cả khi có nhánh đã lỗi.
- `whenComplete` chỉ xem kết quả, lỗi vẫn truyền tiếp.
- Gọi song song cần giới hạn số lời gọi và timeout từng nhánh.
### Điểm phỏng vấn
- `thenApply` khác `thenCompose` thế nào? → `thenApply` đổi giá trị, `thenCompose` nối thêm một CF.
- `cancel(true)` có dừng task không? → Không, CF chỉ đánh dấu đã huỷ, task vẫn chạy.
- Chọn CF hay virtual thread? → Từ Java 21 chọn virtual thread, dùng CF khi thư viện trả về CF.
### Lỗi thường gặp
- Gọi I/O bằng `supplyAsync` trên common pool làm chậm cả JVM.
- `exceptionally(ex -> null)` ở cuối chuỗi che mất cả bug `NullPointerException`.
- Một bước `...Async` quên truyền executor làm log mất trace id.
::::

Trang dashboard cần hồ sơ khách (300 ms), đơn hàng (500 ms) và điểm thưởng (200 ms). Gọi lần lượt mất 1.013 ms, đổi sang `CompletableFuture.supplyAsync` cho chạy cùng lúc thì còn 506 ms. Hai tuần sau, vào giờ đông khách, trang này không phản hồi, và những chỗ không liên quan trong app cũng chậm theo.

## supplyAsync mặc định chạy trên ForkJoinPool.commonPool()

**Luôn truyền executor vào `supplyAsync`, vì pool mặc định dùng chung cho cả JVM và chỉ hợp với việc tính toán ngắn.**

Common pool chỉ có số nhân trừ một thread. Dùng nó để chờ mạng thì việc khác phải xếp hàng. Thử 50 lời gọi, mỗi cái chờ 100 ms:

| Chạy trên | Thời gian |
| --- | --- |
| Common pool, 9 thread | 620 ms |
| Pool riêng 16 thread | 411 ms |
| Mỗi lời gọi một virtual thread | 103 ms |

Dashboard viết lại. Hồ sơ là bắt buộc, còn thiếu điểm thưởng thì vẫn hiện trang và ghi chú:

```java
// io: executor riêng (pool có giới hạn hoặc virtual thread)
List<String> degraded = Collections.synchronizedList(new ArrayList<>());
var p = CompletableFuture.supplyAsync(() -> profileClient.get(id), io);   // bắt buộc
var o = CompletableFuture.supplyAsync(() -> orderClient.of(id), io)       // client có read timeout
        .exceptionally(ex -> { degraded.add("orders"); return List.of(); });
var pt = CompletableFuture.supplyAsync(() -> pointsClient.of(id), io)
        .exceptionally(ex -> { degraded.add("points"); return 0; });
return CompletableFuture.allOf(p, o, pt)
        .orTimeout(1, TimeUnit.SECONDS)        // giải phóng người chờ, không dừng task
        .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.copyOf(degraded)))
        .join();
```

- Tìm trong code chữ `Async(`, chỗ nào chưa truyền executor thì sửa.
- Đặt `exceptionally` ngay sau nhánh được phép thiếu. Đặt ở cuối chuỗi thì che mất mọi lỗi, kể cả bug của bạn.
- Lỗi bị bọc trong `CompletionException`, gọi `getCause()` rồi mới xét kiểu.
- Nối bước bằng `thenApply`. Bước sau cũng trả về `CompletableFuture` thì dùng `thenCompose` để khỏi lồng hai lớp.

## orTimeout và cancel không dừng thread đang chạy

**`orTimeout` chỉ làm người chờ thôi chờ. Timeout thật phải đặt ở HTTP client hoặc JDBC driver.**

| Lệnh | Việc bên dưới |
| --- | --- |
| `orTimeout(1, TimeUnit.SECONDS)` | Vẫn chạy và giữ thread tới khi server kia trả lời |
| `cancel(true)` trên `Future` thường | Thread nhận interrupt |
| `cancel(true)` trên `CompletableFuture` | Vẫn chạy, chỉ bị đánh dấu đã huỷ |

Service kia treo 30 giây thì thread bị giữ 30 giây. Timeout ở client phải ngắn nhất, của cả API dài hơn một chút, và cả hai ngắn hơn thời gian người gọi mình chịu chờ.

## MDC và SecurityContext không tự sang thread khác

**Dữ liệu trong `ThreadLocal` không đi theo khi việc sang thread khác, nên log mất trace id và không còn người dùng đang đăng nhập.**

- Trace id nằm trong MDC, người dùng nằm trong `SecurityContext`. Với executor của Spring, gắn một `TaskDecorator` để chép chúng sang.
- Gọi method `@Async` từ trong cùng class thì nó chạy tuần tự, vì lời gọi không đi qua proxy.
- Method `@Async` trả `void` mà lỗi thì người gọi không biết. Hãy trả về `CompletableFuture<T>`.

## Dùng virtual thread thay cho CompletableFuture từ Java 21

**Virtual thread rẻ nên cứ viết code tuần tự và để thread chờ, tốc độ ngang `CompletableFuture` mà dễ đọc hơn.**

Gửi ba việc vào `Executors.newVirtualThreadPerTaskExecutor()` rồi `get()` từng cái mất 508 ms, so với 506. Stack trace cũng chỉ đúng chỗ.

- Virtual thread không giới hạn số lời gọi sang service kia, nên cần thêm `Semaphore`.
- Giữ `CompletableFuture` khi thư viện đã trả về nó, như `HttpClient.sendAsync`.
- Structured concurrency cho phép một nhánh lỗi thì dừng thật các nhánh khác. Nó vẫn là preview ở JDK 27, bản chính thức nằm trong JDK 28, dự kiến tháng 3/2027.

## Bài tập

### Bài 1: Kiểm chứng orTimeout 800 ms có bảo vệ thread pool

Yêu cầu: `profile` bắt buộc. `orders` và `points` được phép thiếu, mỗi nhánh tối đa 800 ms, lỗi hay quá hạn thì trả rỗng và ghi tên vào `degraded`. AI đưa đoạn dưới và nói "timeout 800 ms bảo vệ pool". Cho `orders` treo 2 giây, `points` ném 503. Câu nói đó sai ở đâu, còn thiếu gì so với yêu cầu, và test nào chỉ ra?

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
Sau 800 ms người chờ được đi tiếp, còn thread chạy `orders` vẫn kẹt tới giây thứ 2. Pool không được bảo vệ gì. Tệ hơn, đó là common pool, vì cả ba nhánh đều không truyền executor.

So với yêu cầu thì `degraded` luôn rỗng nên khách không biết trang đang thiếu dữ liệu. `points` và `profile` thì không có thời hạn nào.

Test: cho `orders` treo, gửi 20 request cùng lúc, sau 1 giây đếm số thread đang bận trong executor. Thêm một dòng kiểm `degraded` có `orders` và `points`.

Sửa: dùng executor riêng, đặt read timeout 800 ms ở HTTP client, ghi tên nhánh vào `degraded` trong `exceptionally` như đoạn mẫu, và đặt `orTimeout` cho cả nhóm.
::::

### Bài 2: Dừng các nhánh còn lại khi một CompletableFuture lỗi

`allOf` chờ mọi nhánh xong, kể cả khi một nhánh đã lỗi từ đầu. Bạn muốn báo lỗi ngay và thôi làm các nhánh còn lại. AI đưa hai cách: tự viết bằng `whenComplete` với `cancel(true)`, hoặc dùng `StructuredTaskScope`. Service đang chạy JDK 21. Bạn chọn cách nào, và khi nào thì đổi ý?

::::deep[Lời giải Bài 2]
Trên JDK 21 mình chọn tự viết. `StructuredTaskScope` ở đó còn là preview, và API đã đổi qua các bản sau, viết bây giờ là phải viết lại.

Biết trước giới hạn của nó: báo lỗi ngay thì được, còn `cancel(true)` không dừng được việc đang chạy. Các nhánh kia vẫn chạy tới khi HTTP client hết giờ, nên timeout ở client mới quyết định thread được trả lại lúc nào.

Mình đổi ý khi lên bản JDK có structured concurrency chính thức. Khi đó nhánh lỗi thì các nhánh khác nhận interrupt và dừng thật, code cũng ngắn hơn vì khỏi tự nối `whenComplete`.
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
