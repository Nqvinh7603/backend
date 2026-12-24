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
  wrong:
    - "Mặc định Spring chỉ rollback với `RuntimeException` và `Error`; checked exception không nằm trong đó."
    - "Spring không bọc exception của bạn: nó được ném nguyên ra ngoài sau khi commit. Muốn rollback phải khai `rollbackFor`."
    - "Method `@Transactional` vẫn khai `throws` checked exception bình thường; compiler không cấm."
---

## Trả lời ngắn

**Nuốt exception** (`catch (Exception e) {}`) biến lỗi thành **dữ liệu sai âm thầm**. Lỗi nghiệp vụ nên là **unchecked exception có tên rõ**, xử lý một chỗ ở **`@RestControllerAdvice`**.

```mermaid
flowchart TD
  S["Service ném<br/>InsufficientBalanceException"] --> T["@Transactional rollback"]
  T --> H["@RestControllerAdvice"]
  H --> P["ProblemDetail RFC 9457"]
```

**3 ý phải nói:**

1. Không nuốt exception: lỗi im lặng tệ hơn crash.
2. Lỗi nghiệp vụ là unchecked, có `code`.
3. Checked exception mặc định không rollback transaction.

## 1. Vì sao không được nuốt exception?

Giống tắt đèn báo cháy cho đỡ ồn: hết kêu nhưng nhà vẫn cháy. Hệ thống chạy tiếp ở trạng thái hỏng và không để lại log.

## 2. Vì sao lỗi nghiệp vụ nên là unchecked?

- **Checked** bắt mọi tầng khai báo `throws`, khó dùng trong lambda, nên hay bị nuốt cho xong.
- **`@Transactional`** mặc định chỉ rollback với unchecked và `Error`; checked thì **vẫn commit**.

```java
public abstract class BusinessException extends RuntimeException {
    private final String code;   // "BALANCE_INSUFFICIENT": client xử lý theo code
    protected BusinessException(String code, String msg) { super(msg); this.code = code; }
}
```

Handler chung đổi `code` thành HTTP status và `ProblemDetail` (định dạng lỗi chuẩn RFC 9457). Chi tiết ở câu [Xử lý lỗi bằng @RestControllerAdvice](https://steelreed.com/interview/spring-boot/spring-restcontrolleradvice-exception-handling/).

## 3. Khi nào mới bắt exception?

Chỉ khi **làm được gì đó**:
- thử lại hoặc dùng phương án dự phòng;
- dịch sang lỗi domain ở adapter, giữ `cause`: `new XxxException(msg, e)`;
- thêm ngữ cảnh rồi ném lại.

Còn lại để nó lan lên handler chung và log ở đó, một lần.

## Câu hỏi nối tiếp

- **"Không tìm thấy" có nên là exception?** Thường không; dùng `Optional` hoặc kết quả có kiểu.
- **Message lỗi tốt có gì?** Hỏng cái gì, với dữ liệu nào; không lộ SQL hay stack trace cho client.
- **Bẫy:** "`@Transactional` rollback với mọi exception." Checked exception mặc định vẫn commit.
