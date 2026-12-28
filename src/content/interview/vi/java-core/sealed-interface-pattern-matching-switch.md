---
title: "Sealed interface và pattern matching cho switch (Java 21) giải quyết vấn đề gì?"
level: mid
access: pro
order: 460
subtopic: classes-enums-records
tier: extended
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
  wrong:
    - "Không tới được lúc chạy: `switch` theo pattern phải exhaustive, thiếu `Pending` là build đã hỏng."
    - "Compiler không âm thầm trả `null` cho case thiếu; nó báo lỗi và bắt bạn xử lý `Pending`."
    - "Thiếu case trong `switch` theo pattern là lỗi, không phải warning, nên build không qua."
---

## Trả lời ngắn

Sealed interface liệt kê đúng những class được implement nó. Nhờ vậy `switch` xử lý thiếu một loại là lỗi biên dịch.

```mermaid
flowchart TD
  S["sealed PaymentResult"] -->|"permits"| R["Approved, Declined,<br/>Pending, GatewayError"]
  R --> W["switch pattern<br/>không cần default"]
  S -->|"thêm Refunded"| X["switch thiếu case<br/>lỗi biên dịch"]
```

**3 ý phải nói:**

1. `switch` trên sealed type không cần `default`.
2. Case có `when` đặt trước case chung.
3. Gặp `null` vẫn ném lỗi, trừ khi viết `case null`.

## 1. Bốn kết quả thanh toán, mỗi kết quả một record

Cổng thanh toán có thể duyệt, từ chối, báo đang chờ, hoặc lỗi. Mỗi kết quả mang dữ liệu khác nhau: duyệt thì có mã giao dịch, từ chối thì có lý do.

```java
sealed interface PaymentResult permits Approved, Declined, Pending, GatewayError {}
record Approved(String txnId) implements PaymentResult {}
record Declined(String reason, boolean retryable) implements PaymentResult {}
record Pending() implements PaymentResult {}
record GatewayError(String code) implements PaymentResult {}
String handle(PaymentResult r) { return switch (r) {
    case Approved a -> markPaid(a.txnId());
    case Declined d when d.retryable() -> retryLater();
    case Declined d -> fail(d.reason());
    case Pending p -> pollLater();
    case GatewayError e -> retryLater(); }; }
```

Đảo hai dòng `Declined` thì code không biên dịch, vì case chung đã nhận hết và case có `when` không bao giờ tới lượt.

## 2. Thêm `Refunded` làm `switch` thiếu case không biên dịch

Với chuỗi `if (r instanceof ...)`, thêm loại mới vẫn build qua và chỉ sai lúc chạy. Với sealed, build dừng ở từng `switch` chưa xử lý `Refunded`.

Cách cũ dùng một class có cờ `approved` và vài field nullable thì còn cho phép trạng thái vô lý, như đã duyệt mà vẫn có lý do từ chối. Tách thành record thì không tạo ra được object như vậy.

## 3. Class con phải là `final`, `sealed` hoặc `non-sealed`

Record vốn đã `final` nên không phải ghi thêm. `non-sealed` mở lại quyền kế thừa cho nhánh đó. Nếu các loại không có dữ liệu riêng thì enum gọn hơn, xem [Sealed interface hay enum](https://steelreed.com/interview/java-core/sealed-interface-vs-enum/).

## Câu hỏi nối tiếp

- **So với Visitor pattern?** `switch` đủ case làm được cùng việc, không cần `accept` và interface visitor.
- **Code đã build từ trước gặp loại mới thì sao?** Ném `MatchException` lúc chạy, cho tới khi được build lại.
- **Bẫy:** Thêm `default` cho chắc là tự tắt phần kiểm tra. Lần sau có `Refunded`, build vẫn qua và nó rơi vào `default`.
