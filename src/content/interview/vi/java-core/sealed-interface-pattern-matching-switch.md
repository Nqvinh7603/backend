---
title: "Sealed interface và pattern matching cho switch (Java 21) giải quyết vấn đề gì?"
level: mid
access: free
order: 460
subtopic: classes-enums-records
tags: [sealed, pattern-matching, java-21]
posts: [java-17-21-record-sealed-pattern-matching, toan-tu-va-re-nhanh-java, enum-va-nested-class]
related: [java-record-vs-class, java-8-to-21-upgrade, java-enum-basics, sealed-interface-vs-enum]
quiz:
  question: "`sealed interface Result permits Ok, Err`, và có `switch` theo pattern không có `default`. Thêm `record Pending` vào `permits` rồi build lại. Chuyện gì xảy ra?"
  options:
    - "Build qua, gặp `Pending` lúc chạy thì rơi vào nhánh rỗng"
    - "Build qua, compiler tự thêm `default` trả `null`"
    - "Build qua với một warning, không có gì phải sửa"
    - "Lỗi biên dịch ở mọi `switch` chưa xử lý `Pending`"
  answer: 3
  why: "Sealed cho compiler biết tập kiểu đóng, nên `switch` exhaustive không cần `default` và thiếu case là lỗi biên dịch. Đó là lợi ích chính so với if/else `instanceof`."
---

## Trả lời ngắn

**Sealed interface** giới hạn chính xác class nào được implement nó (`permits`), tạo **một tập kiểu đóng**. Kết hợp **record** và **pattern matching cho `switch`**, ta có **sum type**: **quên xử lý một biến thể là lỗi biên dịch**.

```mermaid
flowchart TD
  S["sealed PaymentResult"] -->|"permits"| R["Approved, Declined,<br/>Pending, GatewayError"]
  R --> W["switch pattern<br/>không cần default"]
  S -->|"thêm Refunded"| X["switch thiếu case<br/>lỗi biên dịch"]
```

**3 ý phải nói:**

1. **Sealed** + `permits` tạo **tập kiểu đóng** compiler biết hết; class con phải `final`, `sealed` hoặc `non-sealed`.
2. Sealed + **record** + **switch pattern** = **sum type**: mỗi biến thể mang dữ liệu riêng, exhaustive không cần `default`, **thiếu case là lỗi biên dịch**.
3. Case cụ thể (có **`when` guard**) đặt trước case tổng quát; **`case null`** phải viết rõ, nếu không vẫn ném `NullPointerException`.

## 1. Mô hình hoá kết quả thế nào?

```java
sealed interface PaymentResult permits Approved, Declined, Pending, GatewayError {}
record Approved(String txnId, Money amount) implements PaymentResult {}
record Declined(String reason, boolean retryable) implements PaymentResult {}
record Pending(String txnId, Instant checkAfter) implements PaymentResult {}
record GatewayError(int httpStatus, String body) implements PaymentResult {}

String handle(PaymentResult r) {
    return switch (r) {                                      // không cần default
        case Approved a -> markPaid(a.txnId());
        case Declined(var reason, var retry) when retry -> scheduleRetry(reason);
        case Declined d -> fail(d.reason());
        case Pending p -> pollLater(p.checkAfter());
        case GatewayError e -> alert(e.httpStatus());
    };
}
```

## 2. Hơn cách cũ ở đâu?

- **So với `boolean` + nhiều field nullable**: mọi trạng thái hiện rõ trong kiểu.
- **So với ném exception cho kết quả nghiệp vụ**: không lẫn luồng lỗi với luồng bình thường.
- **Thêm `Refunded` vào `permits`**: mọi `switch` chưa xử lý không biên dịch được.

Khi nào chọn sealed thay vì enum thì xem câu [Sealed interface hay enum](/interview/java-core/sealed-interface-vs-enum/).

## 3. Quy tắc của switch pattern (Java 21)?

- **Exhaustive** khi dùng pattern; với sealed type không cần `default`.
- **Thứ tự**: case cụ thể (có `when` guard) trước case tổng quát, nếu không là lỗi dominance.
- **`case null`** phải viết tường minh, nếu không vẫn ném `NullPointerException`.
- **Record pattern lồng nhau** và `var` trong pattern; unnamed pattern `_` chính thức từ Java 22.
- **Class con** của sealed phải là `final`, `sealed` hoặc `non-sealed`, nằm cùng module (hoặc cùng package).

## Câu hỏi nối tiếp

- **So với Visitor pattern?** Switch exhaustive thay được Visitor mà ít boilerplate hơn.
- **Jackson serialize sealed hierarchy thế nào?** Jackson 2 cần `@JsonTypeInfo` + `@JsonSubTypes` (core chưa tự đọc `permits`, trừ khi thêm module ngoài `jackson-modules-java-17-sealed-classes`); Jackson 3 (Spring Boot 4) tự lấy kiểu con từ `permits` nhưng vẫn cần `@JsonTypeInfo`, nên đặt `@JsonTypeName` cố định.
- **Client đã biên dịch gặp biến thể mới?** Ném `MatchException` lúc chạy.
- **Enum cũng nên bỏ `default` trong switch expression?** Có, nếu muốn compiler báo đúng mọi chỗ cần sửa khi thêm hằng mới; `default` làm hằng mới lặng lẽ rơi vào nhánh mặc định.
- **Bẫy:** "Sealed chỉ để chặn kế thừa cho an toàn." Giá trị chính là cho compiler kiểm tra đủ trường hợp.

::::deep[Switch expression so với switch cổ điển]
```java
int fee = switch (tier) {
    case GOLD -> 0;
    case SILVER, BRONZE -> 10;
    case NONE -> {
        log.info("no tier");
        yield 20;               // khối nhiều dòng trả giá trị bằng yield
    }
};
```

| Tiêu chí | Cổ điển `case X:` | Expression `case X ->` |
|---|---|---|
| Lọt case | Có (quên `break`) | Không |
| Trả giá trị | Không | Có |
| Nhiều nhãn một case | Xếp chồng case | `case A, B ->` |
| Bắt phủ đủ | Không | Có (enum, sealed) |
| Gặp `null` | `NullPointerException` | NPE, trừ khi có `case null` (Java 21) |

Vẫn để `default` cho giá trị mở (`String`, `int`) hoặc enum từ hệ thống ngoài khi chủ động muốn nhánh dự phòng (kèm log/metric). `yield` là từ khoá theo ngữ cảnh, chỉ có nghĩa trong khối của switch expression.
::::
