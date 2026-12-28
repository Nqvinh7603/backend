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

Nuốt exception làm lỗi biến mất, còn dữ liệu sai thì ở lại. Lỗi nghiệp vụ nên là unchecked exception có tên rõ, xử lý một chỗ ở `@RestControllerAdvice`.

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

## 1. `catch (Exception e) {}` xoá luôn dấu vết của lỗi

Khách đặt hàng xong không nhận được email. API trả 200, log không có gì. Lệnh gửi mail nằm trong một khối catch rỗng, nên không ai biết nó hỏng từ hôm nào. Nếu bước bị nuốt là trừ kho, hệ thống còn chạy tiếp trên số liệu sai.

## 2. Checked exception không làm `@Transactional` rollback

Mặc định Spring chỉ rollback với `RuntimeException` và `Error`. Method ghi DB rồi ném checked exception thì phần đã ghi vẫn commit, trừ khi khai `rollbackFor`. Checked còn bắt các tầng khai `throws` và khó dùng trong lambda, nên hay bị catch cho xong.

Vì vậy lỗi nghiệp vụ nên kế thừa một class unchecked chung:

```java
public abstract class BusinessException extends RuntimeException {
    private final String code;   // "BALANCE_INSUFFICIENT": client xử lý theo code
    protected BusinessException(String code, String msg) { super(msg); this.code = code; }
}
```

Handler chung đổi `code` thành HTTP status và `ProblemDetail` (định dạng lỗi chuẩn RFC 9457). Chi tiết ở câu [Xử lý lỗi bằng @RestControllerAdvice](https://steelreed.com/interview/spring-boot/spring-restcontrolleradvice-exception-handling/).

## 3. Chỉ catch exception khi xử lý được

Những trường hợp nên catch:

- thử lại được, hoặc có phương án dự phòng;
- dịch sang lỗi domain ở adapter, giữ `cause`: `new XxxException(msg, e)`;
- thêm ngữ cảnh rồi ném lại.

Còn lại cứ để exception lên tới handler chung và log một lần ở đó. Tầng nào cũng log thì một lỗi hiện ra nhiều lần, rất khó đếm.

## Câu hỏi nối tiếp

- **"Không tìm thấy" có nên là exception?** Thường không; dùng `Optional` hoặc kết quả có kiểu.
- **Message lỗi tốt có gì?** Hỏng cái gì, với dữ liệu nào; không lộ SQL hay stack trace cho client.
- **Bẫy:** Catch rồi ném exception mới mà quên truyền `e` làm `cause`. Log chỉ còn chỗ ném lại, mất stack trace của lỗi gốc.
