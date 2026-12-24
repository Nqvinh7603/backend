---
title: "Checked và unchecked exception khác nhau thế nào? Tự tạo exception thì kế thừa lớp nào?"
level: junior
access: pro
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
  wrong:
    - "Compiler không quan tâm file có tồn tại hay không; method có thể ném checked exception thì phải xử lý."
    - "`IOException` kế thừa thẳng `Exception`; `UncheckedIOException` mới là bản `RuntimeException`."
    - "Đây là lỗi biên dịch, không phải warning, và JVM không tự bọc exception nào cả."
---

## Trả lời ngắn

**Checked exception** (như `IOException`) **bắt buộc `catch` hoặc khai báo `throws`**, không thì lỗi biên dịch. **Unchecked** (`RuntimeException` và lớp con) thì không bắt buộc.

```mermaid
flowchart TD
  A["Tự tạo exception"] --> B["Caller phục hồi được?<br/>thử file khác, retry"]
  B -->|"có"| C["Checked<br/>extends Exception"]
  B -->|"không: lỗi nghiệp vụ, bug"| D["Unchecked<br/>extends RuntimeException"]
  D --> E["Xử lý tập trung<br/>@RestControllerAdvice"]
```

**3 ý phải nói:**

1. Lỗi nghiệp vụ thường kế thừa `RuntimeException`.
2. Gói lỗi lại thì luôn giữ lỗi gốc (`cause`).
3. `Error` như hết bộ nhớ thì không bắt.

## 1. Hai loại khác nhau thế nào?

Checked giống biển báo "bắt buộc đội mũ bảo hiểm": compiler ép bạn xử lý. Unchecked giống ổ gà: không ai ép, nhưng gặp thì vẫn ngã.

| | Checked | Unchecked |
|---|---|---|
| Kế thừa | `Exception` | `RuntimeException` |
| Compiler ép xử lý | Có | Không |
| Ví dụ | `IOException` | `IllegalArgumentException` |

## 2. `throw` và `throws` khác gì?

- **`throw`**: lệnh ném lỗi ngay, `throw new IllegalArgumentException("amount < 0")`.
- **`throws`**: ghi ở chữ ký method, báo trước method có thể ném lỗi gì.

## 3. Gói lỗi đúng cách thế nào?

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderSaveException("Cannot save " + order.id(), e); // giữ cause
}
```

Bắt lỗi con trước lỗi cha; dọn tài nguyên bằng try-with-resources.

## Câu hỏi nối tiếp

- **Log lỗi ở đâu?** Một lần ở tầng xử lý chung (`@RestControllerAdvice`); log rồi ném lại sẽ trùng log.
- **Dùng exception để rẽ nhánh bình thường được không?** Không: tạo exception tốn kém; "không tìm thấy" thì trả `Optional`.
- **Bẫy:** "Bắt `Exception` chung cho chắc." Nó nuốt cả bug và che lỗi thật.
