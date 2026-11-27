---
title: "Sealed interface và pattern matching cho switch (Java 21) giải quyết vấn đề gì?"
level: mid
access: free
order: 1090
tags: [sealed, pattern-matching, java-21]
posts: [java-17-21-record-sealed-pattern-matching]
related: [java-record-vs-class, java-8-to-21-upgrade]
---

## Trả lời ngắn

Sealed interface giới hạn chính xác những class nào được implement nó (`permits`), tạo ra một tập kiểu đóng mà compiler biết hết. Kết hợp với record và pattern matching cho `switch`, ta mô hình được kiểu dữ liệu đại số (sum type): mỗi biến thể mang dữ liệu riêng, và `switch` được compiler kiểm tra exhaustive, quên xử lý một biến thể là lỗi biên dịch. Enum cũng là tập đóng nhưng mỗi hằng có cùng cấu trúc và là singleton; interface thường thì ai cũng implement được.

## Giải thích sâu

Ví dụ mô hình kết quả gọi cổng thanh toán:

```java
sealed interface PaymentResult permits Approved, Declined, Pending, GatewayError {}
record Approved(String txnId, Money amount) implements PaymentResult {}
record Declined(String reason, boolean retryable) implements PaymentResult {}
record Pending(String txnId, Instant checkAfter) implements PaymentResult {}
record GatewayError(int httpStatus, String body) implements PaymentResult {}

String handle(PaymentResult r) {
    return switch (r) {                               // không cần default
        case Approved a -> markPaid(a.txnId());
        case Declined(var reason, var retry) when retry -> scheduleRetry(reason);
        case Declined d -> fail(d.reason());
        case Pending p -> pollLater(p.checkAfter());
        case GatewayError e -> alert(e.httpStatus());
    };
}
```

So với trả `boolean` + nhiều field nullable hay ném exception cho kết quả nghiệp vụ, cách này làm mọi trạng thái hiển hiện trong kiểu, và thêm `Refunded` vào `permits` sẽ khiến mọi `switch` chưa xử lý không biên dịch được.

### Quy tắc cần nhớ của switch pattern (Java 21)
- Phải exhaustive khi dùng pattern; với sealed type không cần `default`.
- Thứ tự quan trọng: case cụ thể (có `when` guard) phải đứng trước case tổng quát, nếu không là lỗi dominance.
- `case null` phải viết tường minh, nếu không `switch` vẫn ném `NullPointerException`.
- Record pattern lồng nhau và `var` trong pattern; unnamed pattern `_` chính thức từ Java 22.
- Class con của sealed phải là `final`, `sealed` hoặc `non-sealed`, và nằm cùng module (hoặc cùng package).

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: so sánh với Visitor pattern, switch exhaustive thay thế được mà ít boilerplate hơn.
- Nối tiếp: "Jackson serialize sealed hierarchy thế nào?" → `@JsonTypeInfo` + `@JsonSubTypes` ở Jackson 2 (chưa tự đọc `permits`); Jackson 3 (Spring Boot 4) tự lấy kiểu con từ `permits` nhưng vẫn cần `@JsonTypeInfo` và nên đặt `@JsonTypeName` cố định.
- Lưu ý binary compatibility: thêm biến thể mới với client đã biên dịch sẽ ném `MatchException` lúc runtime.
- **Hiểu lầm thường gặp:** sealed chỉ để "bảo mật" kế thừa. Giá trị chính là cho compiler kiểm tra exhaustive.
