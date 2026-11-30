---
title: "Xử lý lỗi thế nào cho sạch: checked hay unchecked cho lỗi nghiệp vụ, và vì sao không được nuốt exception?"
level: mid
access: pro
order: 530
subtopic: clean-code
tags: [exception, clean-code, spring]
posts: [clean-code-loi-boundary-va-refactor, template-method-va-composition]
related: [clean-code-naming-and-functions, adapter-pattern-vs-facade-decorator, java-checked-vs-unchecked-exceptions, spring-restcontrolleradvice-exception-handling]
---

## Trả lời ngắn

**`catch (Exception e) {}` biến lỗi thành dữ liệu sai âm thầm**: hệ thống chạy tiếp ở trạng thái hỏng, không có log để điều tra. Lỗi nghiệp vụ trong service Spring nên là **unchecked exception có tên rõ** (`InsufficientBalanceException`) kế thừa một lớp gốc, **xử lý tập trung ở `@RestControllerAdvice`** thành response chuẩn (RFC 9457 `ProblemDetail`). Lý do thực tế: **`@Transactional` mặc định chỉ rollback với unchecked exception**.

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

## Tóm tắt

- Không nuốt exception: lỗi âm thầm tệ hơn crash.
- Lỗi nghiệp vụ: unchecked, có tên và `code`, một lớp gốc.
- Xử lý tập trung ở `@RestControllerAdvice` → `ProblemDetail`.
- Checked exception không rollback `@Transactional` mặc định.

## Câu hỏi nối tiếp

- **Có nên dùng exception cho kết quả đoán trước được?** Không; "không tìm thấy" có thể là `Optional` hoặc sealed result.
- **Log ở đâu?** Một chỗ (handler); log-and-rethrow sinh nhiều dòng cho một lỗi.
- **Phân loại lỗi thế nào?** 4xx (client sửa được) vs 5xx (hệ thống); retry được vs không.
- **Bẫy:** "`@Transactional` rollback với mọi exception." Checked exception mặc định vẫn commit.
