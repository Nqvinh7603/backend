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

Trang dashboard cần ba thứ: hồ sơ khách mất 300 ms, đơn hàng 500 ms, điểm thưởng 200 ms. Gọi lần lượt thì khách chờ 1.013 ms. Ba lời gọi không cần kết quả của nhau, nên có người đổi sang `CompletableFuture.supplyAsync` cho chạy cùng lúc. Còn 506 ms, bằng đúng nhánh chậm nhất. Đẹp.

Hai tuần sau, vào giờ đông, trang này đứng. Những chỗ khác trong app, chẳng liên quan gì tới dashboard, cũng chậm theo.

## Nhánh của bạn chạy trên thread của ai

`supplyAsync(() -> ...)` không nói chạy ở đâu thì Java dùng `ForkJoinPool.commonPool()`. Pool này có số thread bằng số nhân trừ một, và cả JVM dùng chung. Nó được làm cho việc tính toán ngắn. Đem nó đi chờ mạng thì vài chục request là hết thread, ai cũng phải xếp hàng.

Thử 50 lời gọi, mỗi cái chờ 100 ms: trên common pool có 9 thread mất 620 ms, trên pool 16 thread riêng mất 411 ms, mỗi lời gọi một virtual thread thì 103 ms. Vì vậy luôn truyền executor làm tham số thứ hai. Tìm trong code chữ `Async(`, chỗ nào thiếu là chỗ cần sửa.

Viết lại dashboard, và quyết luôn thứ gì được phép thiếu. Không có hồ sơ thì chẳng còn gì để hiện. Không có điểm thưởng thì vẫn hiện được trang, chỉ ghi chú là thiếu.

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

`exceptionally` đặt ngay sau nhánh được phép thiếu. Đặt nó ở cuối cả chuỗi rồi trả `null` thì mọi lỗi, kể cả bug của chính bạn, đều biến mất.

Khi lỗi đi ra tới ngoài, nó nằm trong một lớp bọc `CompletionException`. Muốn biết là timeout hay 404 thì gọi `getCause()` trước rồi mới xét kiểu.

Bước sau cần kết quả bước trước thì nối bằng `thenApply`, và nếu bước sau cũng trả về một `CompletableFuture` thì dùng `thenCompose` để khỏi bị lồng hai lớp.

## Đã timeout mà thread vẫn bận

Dòng `orTimeout(1, TimeUnit.SECONDS)` đọc như thể sau một giây mọi thứ dừng lại. Nó chỉ báo cho người đang chờ rằng đừng chờ nữa. Lời gọi HTTP bên dưới vẫn đứng đó, vẫn giữ thread, tới khi server kia trả lời. Service đơn hàng treo 30 giây thì thread của bạn cũng bị giữ 30 giây, dù log ghi timeout từ lâu.

`cancel(true)` cũng thế. Với `Future` thường nó gửi interrupt cho thread đang chạy, với `CompletableFuture` thì không, chỉ đánh dấu là đã huỷ.

Timeout thật phải nằm ở HTTP client hoặc JDBC driver. Đặt ở đó ngắn nhất, timeout của cả API dài hơn một chút, và cả hai phải ngắn hơn thời gian người gọi mình chịu chờ.

## Trace id biến mất khỏi log

Chuyển việc sang thread khác thì những thứ gắn với thread cũ ở lại. Trace id trong MDC và người dùng đang đăng nhập trong `SecurityContext` đều thuộc loại đó. Log của ba nhánh sẽ trống trace id, đúng lúc bạn cần lần theo một request. Với executor của Spring thì gắn một `TaskDecorator` để chép chúng sang.

Dùng `@Async` của Spring cũng có hai chỗ hay quên. Gọi method `@Async` từ trong cùng class thì nó chạy tuần tự như hàm thường, vì lời gọi không đi qua proxy. Và method trả `void` mà lỗi thì người gọi không hề biết, nên hãy trả về `CompletableFuture<T>`.

## Từ Java 21, mình viết kiểu tuần tự

Chuỗi `thenCompose`, `exceptionally` ra đời để khỏi giữ một thread chỉ để chờ, vì thread đắt. Virtual thread thì rẻ, nên lý do đó yếu đi nhiều. Gửi ba việc vào `Executors.newVirtualThreadPerTaskExecutor()`, rồi gọi `get()` từng cái: đo được 508 ms, ngang với 506 của `CompletableFuture`. Code đọc từ trên xuống, và stack trace chỉ đúng chỗ.

Virtual thread không tự giới hạn gì cả. Nghìn request cùng vào là nghìn lời gọi dội sang service kia, nên cần thêm một `Semaphore`. Mình giữ `CompletableFuture` cho chỗ thư viện vốn đã trả về nó, như `HttpClient.sendAsync`.

Còn một thứ đáng chờ là structured concurrency: một nhánh lỗi thì các nhánh khác bị dừng thật. Nó vẫn là preview ở JDK 27, bản chính thức nằm trong JDK 28, dự kiến tháng 3/2027.

## Bài tập

### Bài 1: Timeout 800 ms bảo vệ pool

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

### Bài 2: Một nhánh lỗi thì dừng cả nhóm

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
