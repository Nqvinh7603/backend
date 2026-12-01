---
title: "Checked và unchecked exception khác nhau thế nào? Tự tạo exception thì kế thừa lớp nào?"
level: junior
access: free
order: 510
subtopic: exceptions
tags: [exceptions, error-handling]
posts: [exception-trong-java]
related: [java-final-finally-finalize, try-with-resources-suppressed-exceptions, java-exception-performance-cost]
quiz:
  question: "Method gọi `Files.readString(path)` (khai báo ném `IOException`) mà không `try`/`catch`, cũng không `throws`. Kết quả?"
  options:
    - "Lỗi biên dịch: `IOException` là checked, phải catch hoặc khai báo"
    - "Biên dịch được, chỉ lỗi khi file không tồn tại"
    - "Biên dịch được vì `IOException` kế thừa `RuntimeException`"
    - "Chỉ là warning, JVM tự bọc nó thành `RuntimeException`"
  answer: 0
  why: "Checked exception bị compiler ép xử lý: catch hoặc khai báo `throws`. `IOException` kế thừa `Exception`, không phải `RuntimeException`, nên không được bỏ qua."
---

## Trả lời ngắn

**Checked exception** (`IOException`, `SQLException`) **bắt buộc `catch` hoặc khai báo `throws`**; **unchecked** (`RuntimeException` và lớp con) thì không. Exception nghiệp vụ trong backend hiện đại thường **kế thừa `RuntimeException`**.

```mermaid
flowchart TD
  A["Tự tạo exception"] --> B["Caller phục hồi được?<br/>thử file khác, retry"]
  B -->|"có"| C["Checked<br/>extends Exception"]
  B -->|"không: lỗi nghiệp vụ, bug"| D["Unchecked<br/>extends RuntimeException"]
  D --> E["Xử lý tập trung<br/>@RestControllerAdvice"]
```

**3 ý phải nói:**

1. **Checked** bị compiler ép **catch hoặc `throws`**; **unchecked** thì không; **`Error`** (OOM, StackOverflow) là lỗi môi trường, không bắt.
2. Exception nghiệp vụ **kế thừa `RuntimeException`**, đặt tên theo nghiệp vụ; Spring cũng đổi `SQLException` thành `DataAccessException` unchecked.
3. Gói lại thì **luôn giữ `cause`**, catch **lớp con trước lớp cha**; dọn tài nguyên bằng **try-with-resources**.

## 1. Cây exception trông thế nào?

```
Throwable
├── Error                        (OOM, StackOverflow: không catch)
└── Exception                    (checked)
    ├── IOException, SQLException...
    └── RuntimeException         (unchecked)
        ├── NullPointerException, IllegalArgumentException...
        └── OrderNotFoundException (của bạn)
```

## 2. Checked và unchecked khác nhau thế nào?

| Tiêu chí | Checked | Unchecked |
|---|---|---|
| Kế thừa | `Exception` (không qua `RuntimeException`) | `RuntimeException` |
| Compiler ép xử lý | Có | Không |
| Dùng khi | Caller thật sự phục hồi được (thử file khác, retry) | Lỗi lập trình, lỗi nghiệp vụ xử lý tập trung |
| Ví dụ | `IOException` | `IllegalArgumentException` |

Spring chuyển `SQLException` thành `DataAccessException` unchecked cũng vì lý do này.

## 3. `throw` và `throws` khác gì?

- **`throw`**: lệnh ném một exception cụ thể, `throw new IllegalArgumentException("amount < 0")`.
- **`throws`**: nằm trong chữ ký method, khai báo method có thể ném checked exception nào.

## 4. Catch và gói exception đúng cách?

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderPersistenceException("Cannot save order " + order.id(), e); // giữ cause
}
```

- **Luôn truyền `cause`** để giữ stack trace gốc.
- **Catch lớp con trước lớp cha**: `catch (Exception e)` đứng trước `catch (IOException e)` thì compiler báo "already been caught".
- **Multi-catch** khi cùng cách xử lý: `catch (IOException | SQLException e)`.

## 5. Dọn tài nguyên thế nào cho chắc?

`finally` luôn chạy dù có exception hay `return` (trừ khi JVM dừng hẳn, ví dụ `System.exit`). Với tài nguyên cài `AutoCloseable`, dùng **try-with-resources** thay cho tự đóng trong `finally`:

```java
try (var reader = Files.newBufferedReader(path)) {
    return reader.readLine();
}   // reader.close() tự chạy, kể cả khi readLine() ném lỗi
```

## Câu hỏi nối tiếp

- **Vì sao lambda khó dùng với checked exception?** `Function` và các interface hàm không khai báo `throws`, phải bọc lại.
- **Log exception ở đâu?** Chỉ một lần ở tầng xử lý cuối (ví dụ `@RestControllerAdvice`); log rồi ném lại sẽ trùng log.
- **Đặt tên thế nào?** Theo ý nghĩa nghiệp vụ (`InsufficientBalanceException`), kèm mã lỗi để map ra HTTP status.
- **Dùng exception để điều khiển luồng được không?** Không: tạo exception tốn kém (chụp stack trace) và khó đọc. Trường hợp "không tìm thấy" bình thường thì trả `Optional`; exception dành cho chuyện bất thường.
- **Bẫy:** "Bắt `Exception` chung cho an toàn." Nó nuốt cả bug lập trình và che lỗi thật.
