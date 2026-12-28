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

Checked exception (như `IOException`) phải `catch` hoặc khai báo `throws`, không thì lỗi biên dịch. Unchecked (`RuntimeException` và lớp con) thì compiler không ép.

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

## 1. Compiler bắt xử lý checked exception

Gọi `Files.readString(path)` mà không làm gì thêm, `javac` dừng ở đúng dòng đó với thông báo `unreported exception IOException`. `IOException` kế thừa `Exception`, nên compiler bắt bạn chọn: `catch` tại chỗ, hoặc ghi `throws IOException` lên chữ ký method để người gọi lo. File có tồn tại hay không cũng vậy.

`IllegalArgumentException` thì kế thừa `RuntimeException`. Bạn viết `throw new IllegalArgumentException("amount < 0")` ở đâu cũng được, không ai phải khai báo.

Hai từ dễ lẫn: `throw` là lệnh ném ngay lúc đó, `throws` là lời báo trước trên chữ ký.

## 2. Chọn lớp cha cho exception tự viết

Hỏi xem người gọi có làm được gì với lỗi này không. Đọc file cấu hình hỏng thì còn file dự phòng, checked là hợp lý. Đơn hàng không đủ tồn kho thì các tầng giữa chỉ biết chuyền lên, nên chọn `RuntimeException` và để `@RestControllerAdvice` đổi thành response.

Trong Spring còn một lý do nữa: `@Transactional` mặc định chỉ rollback khi gặp unchecked exception hoặc `Error`.

## 3. Giữ lỗi gốc khi gói `SQLException`

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderSaveException("Cannot save " + order.id(), e); // giữ cause
}
```

Tham số `e` ở cuối giữ stack trace gốc dưới dòng `Caused by`. Quên nó thì log chỉ còn "Cannot save", không biết sai cột nào.

## Câu hỏi nối tiếp

- **Log lỗi ở đâu?** Một lần ở tầng xử lý chung; log rồi ném lại sẽ trùng log.
- **Dùng exception để rẽ nhánh bình thường được không?** Không nên, tạo stack trace tốn kém. "Không tìm thấy" thì trả `Optional`.
- **Bẫy:** `catch (Exception e)` cho chắc ăn sẽ nuốt luôn `NullPointerException` do code sai, và bug đó nằm im tới khi dữ liệu hỏng.
