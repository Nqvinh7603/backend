---
title: "Structured concurrency và ScopedValue: gọi song song an toàn với virtual thread (Java 21–25)"
description: "Khuyến mãi lỗi sau 20 ms mà lời gọi đơn hàng vẫn chạy thêm 2 giây và giữ connection. StructuredTaskScope ở Java 25 dọn chuyện đó ra sao, ScopedValue thay ThreadLocal được tới đâu, và lúc này nên dùng phần nào."
date: 2026-12-09
area: concurrency
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [structured-concurrency, scoped-value, virtual-threads, java-25, threadlocal]
---

:::summary
Structured concurrency buộc các lời gọi song song phải xong hoặc bị huỷ trước khi ra khỏi khối `try` đã tạo ra chúng, nên một nhánh lỗi không để lại nhánh khác chạy vô ích. `ScopedValue` gắn user hay tenant vào đúng một khối code và các nhánh con tự thấy. `ScopedValue` dùng được ngay từ Java 25. `StructuredTaskScope` thì vẫn là preview tới Java 27, và tên gọi trong API có thay đổi giữa các bản.
:::

Trang chi tiết đơn gọi song song hai service bằng `CompletableFuture`: đơn hàng và khuyến mãi. Khuyến mãi lỗi sau 20 ms, request trả 500 ngay, nhưng lời gọi đơn hàng vẫn chạy thêm 2 giây và giữ một connection dù không còn ai đọc kết quả. Giờ cao điểm, 40% connection pool bị giữ theo kiểu ấy. `CompletableFuture` không biết hai lời gọi thuộc cùng một request, và `cancel` cũng không ngắt được thread đang chạy.

## Gọi song song hai service bằng StructuredTaskScope

**Việc nào mở ra trong khối `try` phải kết thúc trước khi khối đóng lại, nên một nhánh lỗi thì nhánh kia bị ngắt theo.**

Quy tắc này gọi là structured concurrency. Đây là bản Java 25, chạy với `--enable-preview`:

```java
static final ScopedValue<User> USER = ScopedValue.newInstance();

OrderPage load(long orderId, User user) throws Exception {
    return ScopedValue.where(USER, user).call(() -> {
        try (var scope = StructuredTaskScope.open(
                Joiner.<Object>awaitAllSuccessfulOrThrow(),
                cf -> cf.withTimeout(Duration.ofSeconds(2)))) {
            var order = scope.fork(() -> orders.find(orderId));         // chạy trên virtual thread
            var promo = scope.fork(() -> promos.forUser(USER.get()));   // thấy USER của cha
            scope.join();   // một nhánh lỗi: FailedException; quá 2 s: TimeoutException
            return new OrderPage(order.get(), promo.get());
        }
    });
}
// order.get() trước join(): IllegalStateException "join not called"
```

Mỗi `fork` mở một virtual thread. `join()` đứng chờ, và `Joiner` quyết định cách chờ, ở đây là cần đủ cả hai kết quả:

```mermaid
flowchart TD
  R["Request: USER = alice"] --> S["StructuredTaskScope.open()"]
  S -->|"fork"| A["Lấy đơn hàng"]
  S -->|"fork"| B["Lấy khuyến mãi"]
  B -->|"lỗi"| X["Huỷ nhánh còn lại"]
  A --> J["join(): đủ kết quả hoặc ném lỗi"]
  X --> J
```

| Chạy thử | Kết quả |
| --- | --- |
| Khuyến mãi lỗi sau 20 ms, đơn hàng cần 2 giây | Đơn hàng bị ngắt ở mili giây 21, `join()` ném lỗi ngay sau đó |
| Đơn hàng treo 5 giây | Hết 2 giây thì cả nhóm bị huỷ |

- Huỷ nghĩa là interrupt thread. Code bắt `InterruptedException` rồi bỏ qua thì scope vẫn phải đợi nó xong.
- Mỗi nhánh vẫn lấy một connection. Fork 50 nhánh vào pool 20 connection thì 30 nhánh phải chờ.

## Truyền user hiện tại bằng ScopedValue thay cho ThreadLocal

**`ScopedValue` gán giá trị cho đúng một khối code, ra khỏi khối thì tự mất, nên không lo quên `remove()` như `ThreadLocal`.**

| | `ThreadLocal` | `ScopedValue` |
| --- | --- | --- |
| Gán | `set` đầu request | `where(USER, user)` cho một khối, muốn đổi thì lồng thêm `where` |
| Dọn | `remove()` cuối request, quên thì request sau trên cùng thread thấy user cũ | Tự mất |

Nhánh mở bằng `fork` tự thấy giá trị của cha. Thread trong `ExecutorService` hay `@Async` thì không, đọc `USER.get()` ở đó nhận `NoSuchElementException: ScopedValue not bound`.

Spring Security và MDC của log vẫn đọc `ThreadLocal`, nên chưa bỏ hẳn được. Hãy dùng `ScopedValue` cho context do team đặt ra, như tenant hay user hiện tại.

## ScopedValue đã chính thức, StructuredTaskScope còn là preview

**`ScopedValue` dùng được luôn từ Java 25. `StructuredTaskScope` còn đổi API qua các bản, nên phải xem code viết cho JDK nào.**

| JDK | `StructuredTaskScope` |
| --- | --- |
| 21 tới 24 | `new StructuredTaskScope.ShutdownOnFailure()` |
| 25 | Dòng trên không biên dịch được, phải gọi `open()` |
| 27 | `join()` ném `ExecutionException` thay cho `FailedException`, quá giờ cũng vậy |
| 28, dự kiến tháng 3/2027 | API đã chốt, giữ như bản 27 |

AI hay trộn API của các phiên bản này với nhau.

Chạy Java 25 mà không muốn bật preview thì nên đợi. Trong lúc đó dùng `ExecutorService`: giữ từng `Future`, đặt timeout, một nhánh lỗi thì gọi `cancel(true)` cho các nhánh kia. Viết dài hơn, dễ quên, nhưng connection được trả lại. Xem [bài về ExecutorService](https://steelreed.com/posts/executorservice-va-virtual-thread/).

## Bài tập

### Bài 1: Duyệt fallback trong code StructuredTaskScope

AI báo: "đã chuyển sang structured concurrency; khuyến mãi lỗi thì trang vẫn hiện". Code chạy trên Java 25. Đọc xem code có làm đúng như AI báo không.

```java
try (var scope = StructuredTaskScope.open()) {
    var order = scope.fork(() -> orders.find(id));
    var promo = scope.fork(() -> promos.find(id));
    scope.join();
    return new Page(order.get(), promo.get());
} catch (StructuredTaskScope.FailedException e) {
    return new Page(orders.find(id), null);   // khuyến mãi lỗi thì bỏ qua
}
```

::::deep[Lời giải Bài 1]
`FailedException` có thể tới từ nhánh nào cũng được. Khuyến mãi lỗi thì trang có hiện, nhưng đơn hàng bị gọi hai lần. Đơn hàng lỗi thì fallback gọi lại đúng service vừa lỗi. Ngoài ra không có timeout, khuyến mãi treo là cả trang treo.

Nhánh nào được phép lỗi thì xử lý lỗi ngay trong nhánh đó: `fork(() -> promoOrNull(id))`, trong đó `promoOrNull` bắt lỗi và trả `null`. Bỏ hẳn khối `catch` ở ngoài và thêm `withTimeout`.

Cần hai test. Cho khuyến mãi ném lỗi, kiểm `orders.find` chỉ được gọi một lần. Cho đơn hàng ném lỗi, kiểm request trả lỗi.
::::

### Bài 2: ScopedValue không có giá trị trong ExecutorService

Sau khi đổi `ThreadLocal` sang `ScopedValue`, dòng `auditExecutor.submit(() -> audit.log(USER.get()))` ném `NoSuchElementException` ở mọi request. Vì sao, và sửa thế nào?

::::deep[Lời giải Bài 2]
Giá trị chỉ có trên thread đang chạy khối `where` và các nhánh fork từ một `StructuredTaskScope` bên trong nó. Thread của `auditExecutor` không thuộc nhóm nào trong hai nhóm đó.

Đọc giá trị ra trước rồi mới nộp việc: `var u = USER.get(); auditExecutor.submit(() -> audit.log(u));`. Nếu code bên trong gọi `USER.get()` ở nhiều chỗ thì gán lại ngay trong task: `ScopedValue.where(USER, u).run(...)`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| structured concurrency | /ˈstrʌktʃərd kənˈkʌrənsi/ | task con không sống lâu hơn khối tạo ra nó | "With structured concurrency no subtask outlives the request." |
| fan-out | /ˈfæn aʊt/ | gọi song song nhiều service | "The page fans out to three services." |
| subtask | /ˈsʌbtæsk/ | task con trong scope | "If one subtask fails, the scope cancels the others." |
| scoped value | /skoʊpt ˈvæljuː/ | giá trị gắn với một khối code | "We pass the tenant as a scoped value, not a ThreadLocal." |
| preview feature | /ˈpriːvjuː ˈfiːtʃər/ | tính năng thử, phải bật `--enable-preview` | "Structured concurrency is still a preview feature in Java 25." |
