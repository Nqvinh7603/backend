---
title: "Xử lý lỗi thế nào cho sạch: checked hay unchecked cho lỗi nghiệp vụ, và vì sao không được nuốt exception?"
level: mid
access: pro
order: 630
subtopic: clean-code
tags: [exception, clean-code, spring]
posts: [clean-code-loi-boundary-va-refactor, template-method-va-composition]
related: [clean-code-naming-and-functions, adapter-pattern-vs-facade-decorator, java-checked-vs-unchecked-exceptions, spring-restcontrolleradvice-exception-handling]
quiz:
  question: "Method `@Transactional` ghi DB rồi ném `InsufficientFundsException extends Exception` (checked). Mặc định chuyện gì xảy ra?"
  options:
    - "Transaction rollback như với mọi exception khác"
    - "Transaction vẫn commit, vì mặc định chỉ rollback với unchecked"
    - "Spring tự bọc nó thành `RuntimeException` rồi rollback"
    - "Lỗi compile vì method `@Transactional` không được ném checked"
  answer: 1
  why: "`@Transactional` mặc định chỉ rollback với unchecked exception và `Error`; checked exception vẫn commit. Đó là một lý do lỗi nghiệp vụ nên là unchecked."
---

## Trả lời ngắn

**Nuốt exception** (`catch (Exception e) {}`) biến lỗi thành **dữ liệu sai âm thầm**. Lỗi nghiệp vụ nên là **unchecked exception có tên rõ**, xử lý tập trung ở **`@RestControllerAdvice`** thành `ProblemDetail` (RFC 9457).

```mermaid
flowchart TD
  S["Service ném<br/>InsufficientBalanceException"] --> T["@Transactional rollback"]
  T --> H["@RestControllerAdvice"]
  H --> P["ProblemDetail RFC 9457"]
```

**3 ý phải nói:**

1. **Không nuốt exception**: lỗi âm thầm tệ hơn crash, hệ thống chạy tiếp ở trạng thái hỏng và không có log.
2. Lỗi nghiệp vụ: **unchecked**, có tên và `code`, chung **một lớp gốc**; log **một chỗ** ở handler.
3. **`@Transactional` mặc định chỉ rollback với unchecked**; checked exception vẫn commit.

## 1. Vì sao chọn unchecked cho lỗi nghiệp vụ?

- **Checked** buộc mọi tầng khai báo `throws` và khó dùng trong lambda/stream, nên hay bị nuốt cho xong. Khác biệt chung giữa hai loại ở câu [Checked và unchecked exception](/interview/java-core/java-checked-vs-unchecked-exceptions/).
- **`@Transactional`** rollback mặc định với `RuntimeException` và `Error`; checked exception thì **commit**, trừ khi khai báo `rollbackFor`.
- **Lombok `@SneakyThrows`** ném checked "lén" qua compiler: `@Transactional` vẫn coi là checked và **commit dữ liệu dở dang**; caller cũng không biết phải bắt.

## 2. Lớp exception nghiệp vụ trông thế nào?

```java
public abstract class BusinessException extends RuntimeException {
    private final String code;
    protected BusinessException(String code, String message) { super(message); this.code = code; }
}
public class InsufficientBalanceException extends BusinessException {
    public InsufficientBalanceException(AccountId id, Money need, Money has) {
        super("BALANCE_INSUFFICIENT", "Account %s needs %s but has %s".formatted(id, need, has));
    }
}
```

Một handler chung ở `@RestControllerAdvice` đổi `code` thành HTTP status và `ProblemDetail`. Cách viết handler ở câu [Xử lý lỗi bằng @RestControllerAdvice](/interview/spring-boot/spring-restcontrolleradvice-exception-handling/).

## 3. Message lỗi tốt có gì?

- **Cái gì hỏng, với dữ liệu nào**: id, giá trị nhận được, giá trị mong đợi; gợi ý cách sửa nếu được.
- **Giữ `cause`** khi bọc: `new XxxException(msg, e)`, để không mất stack trace.
- **Cho log**: chi tiết. **Cho client**: không lộ SQL hay stack trace, có `code` ổn định để client xử lý.

## 4. Khi nào nên bắt exception?

Chỉ khi bạn **làm được gì đó**:
- retry hoặc fallback;
- dịch sang lỗi domain ở boundary (adapter);
- bổ sung ngữ cảnh rồi ném lại.

Còn lại để nó lan lên handler chung. Thật sự cần bỏ qua thì **log có lý do và comment vì sao**.

## Câu hỏi nối tiếp

- **Có nên dùng exception cho kết quả đoán trước được?** Không; "không tìm thấy" có thể là `Optional` hoặc sealed result.
- **Log ở đâu?** Một chỗ (handler); log-and-rethrow sinh nhiều dòng cho một lỗi.
- **Phân loại lỗi thế nào?** 4xx (client sửa được) vs 5xx (hệ thống); retry được vs không.
- **Bẫy:** "`@Transactional` rollback với mọi exception." Checked exception mặc định vẫn commit.
