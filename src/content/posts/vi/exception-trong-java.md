---
title: "Exception trong Java: checked/unchecked, try-catch-finally và call stack"
description: "Hàm thanh toán bắt hết lỗi rồi trả null, và 1.200 đơn treo mà không ai hay. Từ đó đi qua cách ném exception để người gọi biết phải làm gì, checked và unchecked, bắt ở đâu, và đóng file mà không làm mất lỗi."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [checked-exception, try-catch-finally, try-with-resources, call-stack, stack-trace]
---

> Cụm bài **Exception và xử lý lỗi**: **1. Exception trong Java** · [2. Custom exception và xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot)

:::summary
Exception tốt cho người gọi biết họ nên sửa dữ liệu, thử lại hay dừng. Chỉ bắt nó ở chỗ có việc để làm, khi bọc lại thì giữ nguyên nhân gốc, còn file và kết nối thì mở bằng try-with-resources. Hai thứ làm lỗi biến mất nhanh nhất là `catch` rồi trả `null` và `return` trong `finally`.
:::

::::sheet
### Exception là gì
Exception là một **object** mô tả sự cố lúc chạy. Chỗ phát hiện lỗi **`throw`**, chỗ đủ ngữ cảnh mới **`catch`**; không ai bắt thì thread chết.

```mermaid
flowchart TD
  C["method3 phát hiện lỗi: throw"] --> B["method2: không khớp, bay tiếp"]
  B --> A["method1: catch khớp, xử lý"]
  A -.->|không ai bắt| M["JVM in stack trace, thread dừng"]
```

### Cây Throwable
Mọi thứ ném được đều là `Throwable`. **Checked** bị compiler buộc "catch hoặc khai báo `throws`"; **unchecked** thì không.

| Nhánh | Loại | Ví dụ |
| --- | --- | --- |
| `Error` | unchecked, đừng bắt | `OutOfMemoryError` |
| `Exception` (trừ Runtime) | checked | `IOException`, `SQLException` |
| `RuntimeException` | unchecked, thường là bug | `NullPointerException` |

### Bắt exception đúng thứ tự
Các `catch` xét **từ trên xuống**, chỉ handler khớp đầu tiên chạy, nên **lớp con đứng trước lớp cha**.

```java
try {
    process(Files.readString(path));
} catch (NoSuchFileException e) { // cụ thể trước
    log.warn("Thiếu file {}", path);
} catch (IOException e) {         // chung sau
    throw new ConfigException("Đọc lỗi", e);
}
```

### finally và try-with-resources
**`finally`** chạy cả khi `try` ném hay `return`. Với resource, dùng **try-with-resources**: đóng theo thứ tự ngược và giữ exception của `close()` dạng suppressed.

- Không có exception: `finally` và code phía sau đều chạy
- Exception không `catch` nào khớp: `finally` chạy, code phía sau thì không
- Không chạy `finally`: `System.exit()`, JVM crash, thread treo
- `return` trong `finally` nuốt mất exception của `try`

### Dùng exception cho đúng
Ném khi method **không giữ được contract**; bọc lại thì luôn giữ **`cause`**. Chi phí chính là chụp stack trace lúc tạo exception.

- Đừng nuốt lỗi bằng `catch (Exception e) {}`
- Đừng ném `Exception` chung, ném loại cụ thể
- Đừng dùng exception cho luồng điều khiển thường
- Bắt `InterruptedException` thì khôi phục cờ interrupt

### Ghi nhớ
- Checked: compiler buộc catch hoặc khai báo; unchecked: không bắt buộc.
- Catch lớp con trước lớp cha.
- Resource mở bằng try-with-resources, không đóng tay trong `finally`.
- Bọc exception luôn kèm cause.
### Điểm phỏng vấn
- Checked khác unchecked? → Checked bị compiler buộc catch hoặc `throws`.
- `finally` có luôn chạy? → Gần như luôn, trừ `System.exit()`, JVM chết.
- Exception tốn ở đâu? → Chụp stack trace lúc khởi tạo, tỉ lệ độ sâu stack.
### Lỗi thường gặp
- `return` trong `finally` làm exception gốc biến mất không dấu vết.
- Bọc exception mà quên truyền `cause`, mất stack trace gốc.
- Log production chỉ còn tên NPE, mất stack trace: do `OmitStackTraceInFastThrow`.
::::

::::lab
**Nhiệm vụ:** Viết `TransferService` chuyển tiền trong bộ nhớ cho MiniWallet (Phase 0, `wallet-core`) với exception nghiệp vụ riêng, rồi xem caller thấy gì ở từng lỗi.

**Tự viết:** các exception, `TransferService.transfer`, `TransferDemo` · **Được nhờ agent:** `Account`, `LedgerEntry`, khung test.

1. Tạo `WalletException extends RuntimeException` và ba lớp con: `InsufficientFundsException` (mang số dư, số cần), `SameAccountException`, `InvalidAmountException`.
2. Viết `transfer(String fromId, String toId, Money amount)`: kiểm tra hết rồi mới sửa số dư, xong ghi hai `LedgerEntry`.
3. Viết test `assertThrows` cho ba lỗi; mỗi test kiểm tra thêm số dư và ledger không đổi.
4. Viết `TransferDemo.main` thử bốn lần chuyển: `catch (InsufficientFundsException)` trước `catch (WalletException)`, `finally` in `audit written`.
5. Gọi thêm một lần chuyển quá số dư không có `try`, chạy rồi đọc stack trace.

### Kết quả phải thấy
```text
A->B 300: OK, transfer #1 | audit written
A->B 5000: REJECTED, missing 4300.00 VND | audit written
A->A 100: REJECTED, SameAccountException: cannot transfer from account A to itself | audit written
A->B -1: REJECTED, InvalidAmountException: amount must be positive, got -1.00 VND | audit written
A=700.00 VND B=300.00 VND ledger lines=2
Exception in thread "main" miniwallet.core.InsufficientFundsException: account A has 700.00 VND, needs 5000.00 VND
	at miniwallet.core.Account.debit(Account.java:22)
	at miniwallet.core.TransferService.transfer(TransferService.java:38)
	at miniwallet.core.TransferDemo.main(TransferDemo.java:19)
```

### Thử phá
Bọc thân `transfer` trong `try` rồi thêm `finally { return transferId; }`. Exception bị nuốt: test đỏ với `Expected miniwallet.core.InsufficientFundsException to be thrown, but nothing was thrown`, còn demo in `A->B 5000: OK, transfer #-1`.

### Agent hỏi lại bạn
- Vì sao các exception này là unchecked?
- Đảo thứ tự hai `catch` thì compiler báo gì?
- Ghi ledger ném `IOException` sau khi đã trừ tiền: bọc ở đâu, giữ `cause` thế nào, số dư thì sao?
::::

Hàm thanh toán của bạn chạy êm mấy tháng, tới một tối cổng thanh toán bị chậm và cứ quá 3 giây là timeout:

```java
Receipt pay(Gateway gateway, Order order) {
    try {
        return gateway.charge(order);
    } catch (Exception e) {
        log.error("pay failed", e);
        return null;
    }
}
```

Có `try`, có ghi log, nhìn qua là cẩn thận. Nhưng controller nhận `null`, trả về 200 với body rỗng. Sau một giờ cao điểm, 1.200 đơn đứng ở "đang xử lý". Khách không biết nên bấm lại hay chờ. Trong log có đủ lỗi, còn mọi thứ phía trên `pay()` thì tưởng là đã xong.

## Nói cho người gọi biết phải làm gì

`pay()` không biết ai đang gọi mình nên không tự quyết được. Việc của nó là báo lên cho đúng, và người gọi có ba hướng để đi.

```mermaid
flowchart LR
  F["Lỗi xảy ra"] --> I["Đầu vào sai:<br/>caller sửa rồi gửi lại"]
  F --> T["Tạm thời:<br/>caller thử lại"]
  F --> B["Bug, môi trường:<br/>dừng, log, báo 500"]
```

Số tiền âm hay mã giảm giá hết hạn thì khách phải sửa rồi gửi lại, API trả 400 hoặc 409 kèm lý do. Timeout thì lát nữa có thể được, nên thử lại vài lần, vẫn không xong thì trả 503. Còn `null` lọt vào chỗ không được phép, hay máy hết bộ nhớ, thì phía trên không ai cứu được: dừng, ghi đủ stack trace, trả 500.

Viết lại `pay()` để ba hướng đó tách nhau ra:

```java
Receipt pay(Gateway gateway, Order order) {
    if (order.amount() <= 0)                             // đầu vào sai: message kèm giá trị
        throw new IllegalArgumentException("amount must be positive, got " + order.amount());
    try {
        return gateway.charge(order);                    // throws IOException (checked)
    } catch (SocketTimeoutException e) {                 // con của IOException: đặt trước
        throw new PaymentUnavailableException("gateway timeout for order " + order.id(), e);
    } catch (IOException e) {                            // không phục hồi được ở đây
        throw new IllegalStateException("gateway protocol error for order " + order.id(), e);
    }
}
// timeout -> PaymentUnavailableException, cause=java.net.SocketTimeoutException: Read timed out
```

`throw` dừng method ngay tại dòng đó. JVM đi ngược lên từng hàm đang gọi dở, gọi là call stack, tìm `catch` đầu tiên hợp kiểu. Không có ai bắt thì thread dừng và in ra stack trace.

Để ý chữ `e` ở cuối mỗi `throw` trong `catch`. Đó là nguyên nhân gốc (cause). Quên nó thì log chỉ còn "gateway timeout", mất luôn dòng cho biết hỏng ở đâu. Thứ tự hai `catch` cũng vậy: `SocketTimeoutException` là con của `IOException` nên phải đứng trước, đảo lại là không biên dịch được, compiler báo `exception SocketTimeoutException has already been caught`.

## Compiler ép bắt IOException, bỏ qua IllegalArgumentException

Mọi thứ ném được đều là `Throwable`, chia thành `Error` và `Exception`. `Error` là lúc chính JVM gặp nạn, như hết bộ nhớ, đừng bắt. `Exception` thì chia tiếp. `RuntimeException` cùng các con của nó, và cả `Error`, là unchecked: compiler không nhắc gì. Phần còn lại, như `IOException`, là checked: bạn phải `catch` hoặc ghi `throws` ở đầu hàm.

Khi tự viết exception cho nghiệp vụ, mình chọn unchecked. Checked bắt mọi hàm ở giữa phải ghi `throws` dù chúng chẳng làm được gì với lỗi, và vướng ngay khi gọi trong lambda hay stream. Nó chỉ đáng dùng khi người gọi ở sát bên và thật sự có cách xử lý.

Cũng đừng ném exception cho chuyện bình thường. Tìm email mà không có là một kết quả hợp lệ, trả `Optional` cho gọn. Exception tốn nhất ở lúc tạo ra, vì JVM phải chụp lại cả call stack.

## Bắt ở chỗ có việc để làm

Trước khi viết `catch`, thử nói thành lời xem bắt xong bạn làm gì. Đổi sang exception dễ hiểu hơn, như `pay()` vừa làm, là một việc. Thử lại cũng vậy. Nếu câu trả lời chỉ là "ghi log" thì để nó đi tiếp, vì mỗi tầng bắt, ghi rồi ném lại thì một lỗi hiện ra năm lần trong log.

`catch (Exception e)` có chỗ của nó ở vòng ngoài cùng: `@RestControllerAdvice` của Spring, vòng lặp đọc message, một job chạy nền. Chặn ở đó thì một message hỏng không kéo sập cả consumer. [Phần 2](https://steelreed.com/posts/xu-ly-loi-spring-boot/) làm tiếp chỗ này với Spring Boot.

Có một exception dễ bị nuốt nhầm là `InterruptedException`. Nó là lời nhắn "dừng lại đi" gửi cho thread. Không ném lại được thì gọi `Thread.currentThread().interrupt()`, nếu không thread sẽ không biết mình được yêu cầu dừng.

## Đóng file mà không làm mất lỗi

`finally` chạy dù `try` xong êm, ném lỗi hay `return` giữa chừng, nên người ta từng dùng nó để đóng file. Cái bẫy là viết `return` trong đó: exception đang bay ra bị bỏ luôn, hàm trả về như không có chuyện gì.

Giờ thì mở file, `Connection` hay stream bằng try-with-resources, `try (var in = Files.newInputStream(path)) { … }`. Ra khỏi khối là tự đóng, cái mở sau đóng trước. Lỡ lúc đóng cũng lỗi thì exception ban đầu vẫn đi ra, lỗi lúc đóng được gắn kèm và hiện trong stack trace với chữ `Suppressed`.

## Bài tập

### Bài 1: Duyệt hàm retry

Bạn nhờ AI làm cho `pay()` chịu lỗi tốt hơn, nó đưa hàm này kèm câu "thử lại 3 lần, an toàn". Test đường thuận vẫn xanh. Tìm lỗi, nghĩ ra một test làm nó đỏ, rồi sửa.

```java
Receipt payWithRetry(Gateway gateway, Order order) {
    for (int i = 0; i < 3; i++) {
        try {
            return gateway.charge(order);
        } catch (Exception e) {
            log.warn("retry {}", i);
        }
    }
    throw new PaymentUnavailableException("gateway down");
}
```

::::deep[Lời giải Bài 1]
1. Nó thử lại với mọi exception. Thẻ bị từ chối vẫn gọi gateway 3 lần, bug `NullPointerException` cũng được "thử lại". Test: gateway giả luôn ném `CardDeclinedException`, kiểm số lần gọi là 1 và exception nhận được là `CardDeclinedException`. Code này gọi 3 lần rồi báo "gateway down".
2. Exception cuối cùng không mang theo nguyên nhân gốc.
3. Timeout không có nghĩa là chưa trừ tiền. Gọi lại mà không có idempotency key thì khách có thể bị trừ hai lần.

Sửa: gọi `pay()` ở trên thay cho `gateway.charge`, chỉ bắt lỗi tạm thời (`PaymentUnavailableException`), chờ một lúc giữa các lần, gửi cùng một idempotency key cho mọi lần thử, hết lượt thì ném lại kèm lỗi cuối làm `cause`.
::::

### Bài 2: Log mất stack trace

Service chạy được 6 giờ thì log chỉ còn `java.lang.NullPointerException`, không có dòng `at` nào, khoảng 40.000 dòng mỗi phút. Lúc mới khởi động thì stack trace vẫn đầy đủ. Chuyện gì đang xảy ra, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Khi cùng một chỗ ném NPE lặp đi lặp lại, HotSpot biên dịch đoạn đó rồi dùng lại một exception dựng sẵn không có stack trace. Cờ này tên là `OmitStackTraceInFastThrow`, bật mặc định. Thử trên JDK 25 với một vòng lặp chỉ ném NPE thì stack trace mất sau khoảng 6.600 lần, máy khác sẽ ra số khác.

Trong 15 phút đầu, tìm trong log những lần lỗi đầu tiên sau lần khởi động gần nhất. Ở đó còn đủ dòng `at`, và câu báo cho biết biến nào null: `Cannot invoke "Order.id()" because "order" is null`. Log cũ đã bị xoá thì khởi động lại một máy với `-XX:-OmitStackTraceInFastThrow`.

Sửa gốc là chặn `null` từ cửa vào, bằng validate request và `Objects.requireNonNull` trong constructor. Đặt thêm cảnh báo theo tỉ lệ lỗi để lần sau biết sớm hơn 6 giờ. Cờ kia không cần tắt mãi.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| exception | /ɪkˈsɛpʃən/ | ngoại lệ | "An exception signals that a method couldn't fulfill its contract." |
| throw / rethrow | /θroʊ/ | ném / ném lại | "If the handler can't recover, it should rethrow with the original cause." |
| propagate | /ˈprɒpəɡeɪt/ | lan truyền | "Unchecked exceptions propagate up the call stack until something catches them." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi | "The JVM unwinds the call stack frame by frame looking for a matching handler." |
| stack trace | /stæk treɪs/ | vết ngăn xếp | "Never return the stack trace to the client; log it instead." |
| checked exception | /tʃɛkt/ | ngoại lệ được compiler kiểm tra | "Checked exceptions must be either caught or declared." |
| swallow an exception | /ˈswɒloʊ/ | nuốt lỗi (bắt rồi bỏ qua) | "Swallowing exceptions hides bugs and makes incidents hard to debug." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "Wrap the exception but keep the root cause so the stack trace stays complete." |
| suppressed exception | /səˈprɛst/ | ngoại lệ phụ, gắn kèm vào exception chính | "try-with-resources attaches close failures as suppressed exceptions." |
| recover / recoverable | /rɪˈkʌvər/ | phục hồi / có thể phục hồi | "Use checked exceptions only for recoverable conditions." |
