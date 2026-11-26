---
title: "Xử lý lỗi thế nào cho sạch: checked hay unchecked cho lỗi nghiệp vụ, và vì sao không được nuốt exception?"
level: mid
access: pro
order: 260
tags: [exception, clean-code, spring]
posts: [clean-code-loi-boundary-va-refactor, template-method-va-composition]
related: [clean-code-naming-and-functions, adapter-pattern-vs-facade-decorator]
---

## Trả lời ngắn

`catch (Exception e) {}` biến lỗi thành dữ liệu sai âm thầm: hệ thống chạy tiếp ở trạng thái hỏng, không có log để điều tra. Với lỗi nghiệp vụ trong service Spring, dùng unchecked exception có tên rõ (`InsufficientBalanceException`) kế thừa từ một lớp gốc, xử lý tập trung ở `@RestControllerAdvice` thành response chuẩn (RFC 9457 `ProblemDetail`). Lý do thực tế: `@Transactional` mặc định chỉ rollback với unchecked exception.

## Giải thích sâu

### Checked vs unchecked
- Checked buộc mọi tầng khai báo `throws`, lan qua lambda/stream khó chịu, và thường bị bọc hoặc nuốt cho xong.
- `@Transactional` rollback mặc định với `RuntimeException` và `Error`; checked exception thì **commit**, trừ khi khai báo `rollbackFor`.
- Lombok `@SneakyThrows` ném checked exception "lén" qua compiler → `@Transactional` vẫn coi là checked và commit dữ liệu dở dang; caller cũng không biết phải bắt.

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

### Message lỗi tốt có gì
Cái gì hỏng, với dữ liệu nào (id, giá trị nhận được, giá trị mong đợi), và nếu được thì gợi ý cách sửa. Giữ `cause` khi bọc exception (`new XxxException(msg, e)`) để không mất stack trace. Message cho log có thể chi tiết; message trả cho client phải không lộ thông tin nhạy cảm (SQL, stack trace) và có `code` ổn định để client xử lý.

### Khi nào bắt exception
Chỉ bắt khi bạn *làm được gì đó*: retry, fallback, dịch sang lỗi domain ở boundary (adapter), hoặc bổ sung ngữ cảnh rồi ném lại. Còn lại để nó lan lên handler chung. Nếu thực sự cần bỏ qua, log có lý do và comment vì sao.

## Mẹo trả lời / Câu hỏi nối tiếp

- Không dùng exception cho luồng điều khiển bình thường; kết quả có thể đoán trước (không tìm thấy) có thể là `Optional` hoặc sealed result.
- Log ở một chỗ (handler), tránh log-and-rethrow sinh nhiều dòng cho một lỗi.
- Senior: phân loại lỗi 4xx (client sửa được) vs 5xx (hệ thống), và lỗi retry được vs không.
- **Hiểu lầm thường gặp:** "`@Transactional` rollback với mọi exception". Checked exception mặc định vẫn commit.
