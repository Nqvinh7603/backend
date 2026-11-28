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

**Sealed interface** giới hạn chính xác class nào được implement nó (`permits`), tạo **một tập kiểu đóng** mà compiler biết hết. Kết hợp **record** và **pattern matching cho `switch`**, ta có **sum type** (kiểu "một trong các biến thể"): mỗi biến thể mang dữ liệu riêng, và **quên xử lý một biến thể là lỗi biên dịch**.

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

## 3. Khác enum và interface thường thế nào?

| Tiêu chí | Enum | Sealed + record | Interface thường |
|---|---|---|---|
| Tập đóng | Có | Có | Không, ai cũng implement được |
| Dữ liệu mỗi biến thể | Chung cấu trúc | Riêng từng biến thể | Riêng |
| Số instance | Một (singleton) | Nhiều | Nhiều |
| Switch kiểm tra đủ | Có | Có | Không |

## 4. Quy tắc của switch pattern (Java 21)?

- **Exhaustive** khi dùng pattern; với sealed type không cần `default`.
- **Thứ tự**: case cụ thể (có `when` guard) trước case tổng quát, nếu không là lỗi dominance.
- **`case null`** phải viết tường minh, nếu không vẫn ném `NullPointerException`.
- **Record pattern lồng nhau** và `var` trong pattern; unnamed pattern `_` chính thức từ Java 22.
- **Class con** của sealed phải là `final`, `sealed` hoặc `non-sealed`, nằm cùng module (hoặc cùng package).

## Tóm tắt

- Sealed = tập kiểu đóng, compiler biết hết.
- Sealed + record + switch = sum type, kiểm tra đủ lúc biên dịch.
- Case cụ thể trước case tổng quát; `case null` phải viết rõ.
- Thêm biến thể: compiler chỉ mọi chỗ cần sửa.

## Câu hỏi nối tiếp

- **So với Visitor pattern?** Switch exhaustive thay được Visitor mà ít boilerplate hơn.
- **Jackson serialize sealed hierarchy thế nào?** Jackson 2 cần `@JsonTypeInfo` + `@JsonSubTypes` (core chưa tự đọc `permits`, trừ khi thêm module ngoài `jackson-modules-java-17-sealed-classes`); Jackson 3 (Spring Boot 4) tự lấy kiểu con từ `permits` nhưng vẫn cần `@JsonTypeInfo`, nên đặt `@JsonTypeName` cố định.
- **Client đã biên dịch gặp biến thể mới?** Ném `MatchException` lúc chạy.
- **Bẫy:** "Sealed chỉ để chặn kế thừa cho an toàn." Giá trị chính là cho compiler kiểm tra đủ trường hợp.
