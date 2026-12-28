---
title: "Structured concurrency giải quyết gì mà CompletableFuture không làm được, và StructuredTaskScope ở Java 25 dùng ra sao?"
level: senior
access: pro_only
order: 530
subtopic: java-25-concurrency
tags: [structured-concurrency, structuredtaskscope, virtual-thread, java-25]
posts: [structured-concurrency-va-scoped-value, completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-parallel-calls-timeout, scopedvalue-vs-threadlocal, java-virtual-threads, virtual-thread-pinning-jep-491]
quiz:
  question: "Java 25, `StructuredTaskScope.open()` fork hai nhánh; nhánh A ném lỗi sau 10 ms, nhánh B cần 5 giây. `join()` làm gì?"
  options:
    - "Chờ đủ 5 giây cho B xong rồi mới ném lỗi của A"
    - "Trả về bình thường; lỗi của A chỉ hiện khi gọi `a.get()`"
    - "Bỏ mặc B chạy nền và ném lỗi của A ngay"
    - "Huỷ B (interrupt) và ném `FailedException` bọc lỗi của A"
  answer: 3
  why: "Joiner mặc định của `open()` là chờ mọi nhánh thành công: một nhánh lỗi thì scope huỷ các nhánh còn lại và `join()` ném `FailedException`. Không có nhánh nào chạy nền sau khi khối `try` kết thúc."
  wrong:
    - "Scope huỷ B ngay khi A lỗi, nên `join()` ném lỗi gần như tức thì chứ không chờ đủ 5 giây."
    - "Với joiner mặc định, chính `join()` ném lỗi. Không cần gọi `get()` trên subtask mới thấy."
    - "B bị interrupt, và scope chờ B dừng hẳn rồi mới đóng. Không task nào sống lâu hơn khối `try`."
---

## Trả lời ngắn

Task con không sống lâu hơn khối `try` tạo ra nó. Một nhánh lỗi thì các nhánh khác bị huỷ. Ở Java 25 vẫn là preview (JEP 505).

```mermaid
flowchart TD
  O["open()"] --> F1["fork: đơn hàng"]
  O --> F2["fork: khuyến mãi"]
  F2 -->|"lỗi"| C["Huỷ nhánh còn lại"]
  F1 --> J["join()"]
  C --> J
  J --> E["Kết quả, hoặc FailedException"]
```

**3 ý phải nói:**

1. Lỗi, huỷ, timeout đi theo cây cha–con.
2. Mỗi nhánh một virtual thread.
3. API Java 25 khác Java 21.

## 1. Huỷ task còn lại khi một task lỗi

Trang chi tiết cần đơn hàng và khuyến mãi, bạn gọi song song. Khuyến mãi lỗi sau 10 ms, còn đơn hàng cần 5 giây. Với `CompletableFuture.allOf(...)`, bạn vẫn chờ đủ 5 giây mới nhận lỗi, và `cancel()` cũng không interrupt được thread đang chạy. Muốn dừng sớm thì phải tự viết code huỷ cho từng future.

`StructuredTaskScope` làm sẵn chuyện đó:

```java
try (var scope = StructuredTaskScope.open()) {
    var order = scope.fork(() -> orders.find(id));
    var promo = scope.fork(() -> promos.find(id));
    scope.join();                                   // lỗi: FailedException
    return new Page(order.get(), promo.get());     // get() trước join(): IllegalStateException
}
```

Khuyến mãi lỗi thì scope interrupt nhánh đơn hàng, `join()` ném `FailedException` bọc lỗi gốc. Khối `try` chờ mọi nhánh dừng hẳn mới đóng, nên code nào lờ interrupt đi sẽ giữ bạn lại ở đây.

Đặt hạn chung bằng `open(joiner, cf -> cf.withTimeout(Duration.ofSeconds(2)))`; quá hạn thì `join()` ném `TimeoutException`.

## 2. Chọn `Joiner` theo kết quả cần chờ

| Cần | Joiner |
| --- | --- |
| Đủ mọi kết quả | mặc định, `awaitAllSuccessfulOrThrow()` |
| Kết quả nhanh nhất | `anySuccessfulResultOrThrow()` |
| Nhánh tuỳ chọn được lỗi | `awaitAll()` rồi xem `subtask.state()` |

Nếu thiếu khuyến mãi mà trang vẫn hiện được thì dùng dòng cuối.

## Câu hỏi nối tiếp

- **AI sinh `new StructuredTaskScope.ShutdownOnFailure()`?** Đó là API Java 21–24, không biên dịch trên 25.
- **Gọi `fork` từ thread khác được không?** Không, chỉ thread mở scope; thread khác nhận `WrongThreadException`.
- **Bẫy:** Fork 1.000 nhánh vì virtual thread rẻ. Pool có 10 connection thì 990 nhánh đứng chờ, nên vẫn phải giới hạn song song.
