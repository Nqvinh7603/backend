---
title: "Structured concurrency và ScopedValue: gọi song song an toàn với virtual thread (Java 21–25)"
description: "Vì sao fan-out bằng CompletableFuture để lại task mồ côi khi một nhánh lỗi; StructuredTaskScope ở Java 25 (open, fork, join, Joiner, timeout) khác gì API ở Java 21; ScopedValue thay ThreadLocal cho context theo request; phần nào còn preview và cách duyệt code AI viết bằng API mới."
date: 2026-12-09
area: concurrency
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [structured-concurrency, scoped-value, virtual-threads, java-25, threadlocal]
---

:::summary
```mermaid
flowchart TD
  R["Request: USER = alice"] --> S["StructuredTaskScope.open()"]
  S -->|"fork"| A["Lấy đơn hàng"]
  S -->|"fork"| B["Lấy khuyến mãi"]
  B -->|"lỗi"| X["Huỷ nhánh còn lại"]
  A --> J["join(): đủ kết quả hoặc ném lỗi"]
  X --> J
```

- **Structured concurrency**: task con sống trong một khối `try`; ra khỏi khối thì mọi task con đã xong hoặc đã bị huỷ.
- Một nhánh lỗi thì scope huỷ các nhánh còn lại, `join()` ném `FailedException`; không còn task mồ côi.
- `StructuredTaskScope` vẫn là **preview** ở Java 25 (JEP 505); API khác hẳn bản Java 21.
- **ScopedValue** chính thức từ Java 25 (JEP 506): context bất biến gắn với một khối code, task con trong scope tự thấy.
- ScopedValue không tự sang `ExecutorService`; Spring Security và MDC vẫn đọc `ThreadLocal`.

**Đọc tiếp nếu:** service của bạn gọi song song 2–5 API trong một request, hoặc AI vừa sinh code `StructuredTaskScope` cho bạn duyệt.
:::

## 1. Vấn đề

Trang chi tiết đơn gọi song song hai service bằng `CompletableFuture`: đơn hàng và khuyến mãi. Khuyến mãi lỗi sau 20 ms, request trả 500 ngay. Lời gọi đơn hàng vẫn chạy thêm 2 giây, giữ một connection. Lúc cao điểm, **40%** connection pool bị giữ bởi kết quả không ai đọc.

## 2. Ý chính

Code tuần tự có cấu trúc sẵn: hàm con xong thì hàm cha mới chạy tiếp. **Structured concurrency** áp cùng luật cho task song song: task con không sống lâu hơn khối code tạo ra nó. Lỗi, huỷ và timeout đi theo cây cha–con; thread dump dạng JSON cũng hiện đúng cây đó.

| | `ExecutorService`, `CompletableFuture` | `StructuredTaskScope` |
| --- | --- | --- |
| Một nhánh lỗi | nhánh khác chạy tiếp | nhánh khác bị interrupt |
| Thread cha bị interrupt | task con không biết | task con bị huỷ theo |
| Task sống tới khi | có người nhớ gọi `cancel` | ra khỏi khối `try` |
| `ScopedValue` của cha | không thấy | task con thấy |

### 2.1 ScopedValue khác ThreadLocal thế nào?

- **`ThreadLocal`**: `set` ở đâu cũng được, sống tới khi `remove()`. Quên `remove()` là rò sang request sau trong thread pool.
- **`ScopedValue`**: `where(KEY, v).run(...)` gán giá trị cho đúng khối đó; ra khỏi khối là hết. Không có `set`.
- Cần giá trị khác cho một đoạn con thì gán lại bằng một `where` lồng bên trong.

### 2.2 Dùng khi nào?

| Dùng khi | Không dùng khi |
| --- | --- |
| Fan-out 2–10 lời gọi I/O trong một request, cần "đủ cả" hoặc "cái nhanh nhất" | Job nền bắn rồi quên |
| Context bất biến theo request: user, tenant, trace id | Giá trị phải đổi giữa chừng, hoặc phải sang thread pool khác |
| Team chấp nhận `--enable-preview` cho structured concurrency | Thư viện chỉ đọc `ThreadLocal` (Spring Security, MDC) |

## 3. Trong Java

Java 25, chạy với `--enable-preview`. `open()` mặc định chờ mọi nhánh thành công; một nhánh lỗi thì huỷ phần còn lại.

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

Joiner khác: `anySuccessfulResultOrThrow()` lấy kết quả nhanh nhất, `awaitAll()` chờ hết rồi tự xem `subtask.state()`. Ngôn ngữ khác: Kotlin có `coroutineScope`, Go có `errgroup.WithContext`.

## 4. Làm việc với AI

**Giao cho AI:** chuyển các đoạn fan-out `CompletableFuture` sang `StructuredTaskScope`, viết test cho nhánh lỗi và timeout.

**Tự kiểm trong code AI viết:**

- [ ] API khớp JDK đang chạy: Java 25 dùng `StructuredTaskScope.open()`; `new StructuredTaskScope.ShutdownOnFailure()` là API Java 21–24, không biên dịch trên 25.
- [ ] Build, test và lệnh chạy đều có `--enable-preview`.
- [ ] `fork`, `join` gọi trên thread đã mở scope; gọi từ thread khác ném `WrongThreadException`.
- [ ] Có timeout, và số nhánh song song không vượt tài nguyên hẹp nhất (connection pool).
- [ ] Code đọc `ScopedValue` không chạy qua `ExecutorService` hay `@Async`; ở đó giá trị chưa được gán.

## 5. Bài tập

### Bài 1: Duyệt fallback do AI viết

AI báo: "đã chuyển sang structured concurrency; khuyến mãi lỗi thì trang vẫn hiện".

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
- `FailedException` đến từ **bất kỳ** nhánh nào. Đơn hàng lỗi thì fallback gọi lại `orders.find` và lỗi lần nữa; khuyến mãi lỗi thì đơn hàng bị gọi hai lần.
- Không có timeout: khuyến mãi treo thì cả request treo.
- Sửa: nhánh không bắt buộc tự bắt lỗi, `fork(() -> promoOrNull(id))`; thêm `withTimeout`. Hoặc dùng `Joiner.awaitAll()` rồi xem `promo.state()` là `SUCCESS` hay `FAILED`.
- Test: cho khuyến mãi ném lỗi, kiểm `orders.find` chỉ được gọi một lần; cho đơn hàng ném lỗi, kiểm request trả lỗi.
::::

### Bài 2: Log audit mất user

Sau khi đổi `ThreadLocal` sang `ScopedValue`, dòng `auditExecutor.submit(() -> audit.log(USER.get()))` ném `NoSuchElementException` ở 100% request. Vì sao, sửa thế nào?

::::deep[Lời giải Bài 2]
- `ScopedValue` chỉ đi theo thread đang chạy khối `where` và task con fork trong `StructuredTaskScope`. Thread của `auditExecutor` chưa được gán nên `get()` ném lỗi.
- Sửa: đọc giá trị trước khi submit, `var u = USER.get(); auditExecutor.submit(() -> audit.log(u));`. Hoặc gán lại trong task: `ScopedValue.where(USER, u).run(...)`.
::::

## Tóm tắt

- Task con sống trong khối `try`; ra khỏi khối là xong hoặc bị huỷ.
- `open()` mặc định: một nhánh lỗi thì huỷ cả nhóm, `join()` ném `FailedException`.
- Java 25: structured concurrency còn preview, ScopedValue đã chính thức.
- ScopedValue chỉ sang task con của scope, không sang executor khác.
- Luôn có timeout và giới hạn số nhánh theo tài nguyên hẹp nhất.

Đọc thêm: [ExecutorService, thread pool và virtual thread](/posts/executorservice-va-virtual-thread).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| structured concurrency | /ˈstrʌktʃərd kənˈkʌrənsi/ | task con không sống lâu hơn khối tạo ra nó | "With structured concurrency no subtask outlives the request." |
| fan-out | /ˈfæn aʊt/ | gọi song song nhiều service | "The page fans out to three services." |
| subtask | /ˈsʌbtæsk/ | task con trong scope | "If one subtask fails, the scope cancels the others." |
| scoped value | /skoʊpt ˈvæljuː/ | giá trị gắn với một khối code | "We pass the tenant as a scoped value, not a ThreadLocal." |
| preview feature | /ˈpriːvjuː ˈfiːtʃər/ | tính năng thử, phải bật `--enable-preview` | "Structured concurrency is still a preview feature in Java 25." |
