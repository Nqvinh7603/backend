---
title: "Exception trong Java: checked/unchecked, try-catch-finally và call stack"
description: "Một lỗi phải cho người gọi biết họ làm được gì: sửa đầu vào, thử lại hay dừng. Cây Throwable, checked và unchecked, try-catch-finally, try-with-resources, lan truyền qua call stack, chi phí stack trace và cách duyệt code xử lý lỗi do AI viết."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [checked-exception, try-catch-finally, try-with-resources, call-stack, stack-trace]
---

> Cụm bài **Exception và xử lý lỗi**: **1. Exception trong Java** · [2. Custom exception và xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot)

:::summary
```mermaid
flowchart LR
  F["Lỗi xảy ra"] --> I["Đầu vào sai:<br/>caller sửa rồi gửi lại"]
  F --> T["Tạm thời:<br/>caller thử lại"]
  F --> B["Bug, môi trường:<br/>dừng, log, báo 500"]
```

- Mỗi lỗi phải trả lời một câu: người gọi **làm được gì**: sửa đầu vào, thử lại, hay dừng.
- Exception tách chỗ *phát hiện* lỗi khỏi chỗ *quyết định*; bắt ở tầng có đủ ngữ cảnh, không bắt ở mọi tầng.
- Checked: compiler buộc "catch hoặc khai báo `throws`"; unchecked (`RuntimeException`, `Error`) thì không. `catch` lớp con trước lớp cha.
- `finally` chạy cả khi `try` ném hay `return`; resource mở bằng try-with-resources; `return` trong `finally` nuốt mất exception.
- Bọc lại thì giữ `cause`; không nuốt lỗi, không ném `Exception` chung; chi phí nằm ở chụp stack trace.

**Đọc tiếp nếu:** code của bạn có `catch (Exception e)`, hoặc bạn sắp duyệt code retry, xử lý lỗi do AI viết.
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
Mọi thứ ném được đều là `Throwable`. **Checked** bị compiler bắt "catch hoặc khai báo `throws`"; **unchecked** thì không.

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

- Không exception: `cleanup` và code sau đều chạy
- Exception không khớp catch: `cleanup` chạy, code sau không
- Ngoại lệ: `System.exit()`, JVM crash, thread treo
- `return` trong `finally` nuốt mất exception của `try`

### Dùng exception cho đúng
Ném khi method **không giữ được contract**; bọc lại thì luôn giữ **`cause`**. Chi phí chính là chụp stack trace lúc tạo exception.

- Đừng nuốt lỗi bằng `catch (Exception e) {}`
- Đừng ném `Exception` chung, ném loại cụ thể
- Đừng dùng exception cho luồng điều khiển thường
- Bắt `InterruptedException` thì khôi phục cờ interrupt

### Ghi nhớ
- Checked: compiler bắt catch hoặc khai báo; unchecked: không bắt buộc.
- Catch lớp con trước lớp cha.
- Resource mở bằng try-with-resources, không đóng tay trong `finally`.
- Bọc exception luôn kèm cause.
### Điểm phỏng vấn
- Checked khác unchecked? → Checked bị compiler bắt catch hoặc `throws`.
- `finally` có luôn chạy? → Gần như luôn, trừ `System.exit()`, JVM chết.
- Exception tốn ở đâu? → Chụp stack trace lúc khởi tạo, tỉ lệ độ sâu stack.
### Lỗi thường gặp
- `return` trong `finally` làm exception gốc biến mất không dấu vết.
- Bọc exception mà quên truyền `cause`, mất stack trace gốc.
- Log production chỉ có NPE trơn: do `OmitStackTraceInFastThrow`.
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

## 1. Vấn đề

Cổng thanh toán timeout 3 giây. Hàm `pay()` có `catch (Exception e) { log.error(...); return null; }`, controller trả 200 với body rỗng. Trong một giờ cao điểm, **1.200 đơn** hiện "đang xử lý" mãi, không ai biết nên thử lại hay báo khách.

## 2. Ý chính

Chỗ phát hiện lỗi hiếm khi biết nên làm gì. Nó phải mang đủ thông tin để tầng trên chọn. Tầng giữa không đủ ngữ cảnh thì để lỗi bay lên; tầng biên (controller, consumer, job) mới quyết định.

| Loại lỗi | Caller làm được gì | Java | Tầng biên trả |
| --- | --- | --- | --- |
| Đầu vào sai, vi phạm nghiệp vụ | sửa rồi gửi lại | `IllegalArgumentException`, exception nghiệp vụ | 400, 409 kèm lý do |
| Tạm thời (timeout, mất kết nối) | thử lại sau | `SocketTimeoutException` bọc thành exception riêng | retry có giới hạn, hoặc 503 |
| Bug, môi trường hỏng | không gì, chỉ dừng | `NullPointerException`, `OutOfMemoryError` | 500, log đủ stack trace |

Hàm `pay()` ở mục 1 gộp cả ba loại thành một `null`, nên không tầng nào chọn được nữa.

### 2.1 Checked hay unchecked?

Cây: `Throwable` → `Error` (JVM gặp nạn, đừng bắt) và `Exception` → `RuntimeException` (unchecked). **Checked** là `Exception` không thuộc `RuntimeException`: compiler buộc bạn catch hoặc khai báo `throws`. Đây chỉ là luật của compiler; JVM không phân biệt.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Exception nghiệp vụ unchecked | vi phạm quy tắc, caller cần mã lỗi và dữ liệu | "không có" là kết quả bình thường |
| `Optional` | "không tìm thấy" là kết quả hợp lệ | lỗi caller không được bỏ qua |
| Checked exception | API hẹp, caller gần và phục hồi được | lỗi phải đi qua lambda, stream, nhiều tầng |
| Bắt rồi bọc lại kèm `cause` | ở ranh giới: `IOException` thành lỗi domain | ở mọi tầng, chỉ để log rồi ném lại |
| `catch (Exception e)` | handler ngoài cùng: `@RestControllerAdvice`, vòng lặp consumer | trong code nghiệp vụ |

`finally` chạy dù `try` xong, ném hay `return`. `return` trong `finally` **nuốt** exception của `try`. Resource (`Connection`, stream) mở bằng **try-with-resources**: đóng tự động, lỗi khi đóng được giữ lại dạng suppressed.

## 3. Trong Java

Ném loại lỗi nói đúng việc caller làm được, giữ `cause` khi bọc.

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

Không `catch (Exception e)`, không `return null`. Ngôn ngữ khác: Go `fmt.Errorf("charge %s: %w", id, err)` giữ cause; Node.js `new Error(msg, { cause })`.

::::deep[Chi phí exception và NPE mất stack trace]
- Phần đắt của exception là **chụp stack trace** lúc tạo, không phải `throw`. Đừng dùng exception cho luồng điều khiển bình thường (kiểm email đã tồn tại chưa).
- **Helpful NullPointerException** (Java 14+) ghi tên biến null: `Cannot invoke "Order.id()" because "order" is null`.
- HotSpot bật mặc định `-XX:+OmitStackTraceInFastThrow`: cùng một NPE ném lặp lại ở code đã JIT thì JVM dùng lại một instance **không có stack trace**. Log production lúc đầu có đủ dòng `at`, vài giờ sau chỉ còn `java.lang.NullPointerException` trơn.
- Bắt `InterruptedException` thì gọi `Thread.currentThread().interrupt()` hoặc ném lại; nuốt nó làm thread không dừng được.
::::

## 4. Làm việc với AI

AI hay viết xử lý lỗi "cho chắc": bắt `Exception`, log rồi trả `null`, retry mọi thứ. Code chạy, test happy path xanh, nhưng caller mất khả năng quyết định.

**Giao cho AI:** liệt kê mọi exception một method có thể ném (kể cả từ thư viện), viết test `assertThrows` cho từng nhánh, tóm tắt stack trace dài thành "lỗi gốc ở frame nào của code mình".

**Tự kiểm trong code AI viết:**

- [ ] Không có `catch (Exception e)` ngoài handler ngoài cùng; không `catch` rồi `return null`.
- [ ] Mọi chỗ bọc exception đều truyền `cause`.
- [ ] Retry chỉ cho lỗi tạm thời, có giới hạn, và thao tác idempotent.
- [ ] Resource mở bằng try-with-resources; không `return` trong `finally`.
- [ ] Test kiểm cả loại exception lẫn trạng thái không đổi (số dư, dữ liệu).

## 5. Bài tập

### Bài 1: Duyệt hàm retry

AI mô tả: "chịu lỗi tốt, thử lại 3 lần". Tìm lỗi, nêu test chứng minh, sửa.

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
1. **Retry mọi exception**: thẻ bị từ chối vẫn gọi gateway 3 lần, NPE do bug cũng "thử lại". Test: gateway giả luôn ném `CardDeclinedException`, assert số lần gọi là 1 và exception là `CardDeclinedException`; code hiện tại gọi 3 lần và báo "gateway down".
2. **Mất cause**: exception cuối không mang lỗi gốc.
3. **Retry trừ tiền không có khoá idempotency**: timeout không có nghĩa là chưa trừ; thử lại có thể trừ hai lần.

Sửa: chỉ bắt `PaymentUnavailableException` (lỗi tạm thời), backoff giữa các lần, gửi cùng một idempotency key cho mọi lần thử, và ném lại kèm lỗi cuối làm `cause`.
::::

### Bài 2: Đọc sự cố log mất stack trace

Service chạy 6 giờ thì log chỉ còn `java.lang.NullPointerException` trơn, không dòng `at` nào, khoảng 40.000 dòng mỗi phút. Lúc mới khởi động thì có stack trace đầy đủ. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** `OmitStackTraceInFastThrow`: NPE lặp lại ở code đã JIT dùng lại instance không có stack trace.
- **15 phút:** tìm trong log những lần đầu tiên của lỗi sau lần khởi động gần nhất; ở đó còn đủ stack trace và tên biến null. Log đã xoay vòng mất thì khởi động lại một instance với `-XX:-OmitStackTraceInFastThrow`.
- **Sửa gốc:** chặn null ở biên (validate đầu vào, `Objects.requireNonNull` trong constructor); thêm cảnh báo theo tỉ lệ lỗi. Không cần tắt cờ vĩnh viễn.
::::

## Tóm tắt

- Mỗi lỗi thuộc một nhóm: đầu vào sai, tạm thời, bug; caller làm việc khác nhau với từng nhóm.
- Checked bị compiler buộc catch hoặc `throws`; catch lớp con trước lớp cha.
- Bắt ở tầng có quyết định; bọc thì giữ `cause`; không nuốt lỗi.
- Try-with-resources cho resource; không `return` trong `finally`.
- Chỉ retry lỗi tạm thời, có giới hạn, trên thao tác idempotent.

Đọc thêm: [Phần 2: Custom exception và xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot).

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
| suppressed exception | /səˈprɛst/ | ngoại lệ bị nén | "try-with-resources attaches close failures as suppressed exceptions." |
| recover / recoverable | /rɪˈkʌvər/ | phục hồi / có thể phục hồi | "Use checked exceptions only for recoverable conditions." |
