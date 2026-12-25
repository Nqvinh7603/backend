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

**Sealed interface** liệt kê đúng những class được implement nó (`permits`). Dùng với `switch` thì **quên xử lý một loại là lỗi biên dịch**.

```mermaid
flowchart TD
  S["sealed PaymentResult"] -->|"permits"| R["Approved, Declined,<br/>Pending, GatewayError"]
  R --> W["switch pattern<br/>không cần default"]
  S -->|"thêm Refunded"| X["switch thiếu case<br/>lỗi biên dịch"]
```

**3 ý phải nói:**

1. `switch` trên sealed type không cần `default`.
2. Case có điều kiện `when` đặt trước case chung.
3. Gặp `null` vẫn ném lỗi, trừ khi viết `case null`.

## 1. Mô hình hoá kết quả thanh toán thế nào?

Giống phiếu khảo sát có đúng 4 ô để tick: compiler biết hết các ô, thiếu ô nào là báo ngay.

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

## 2. Hơn cách cũ ở đâu?

- So với class có cờ `boolean` và nhiều field `null`: mọi trạng thái hiện rõ trong kiểu.
- So với ném exception cho kết quả nghiệp vụ: không lẫn lỗi với kết quả bình thường.
- Thêm `Refunded` vào `permits`: mọi `switch` chưa xử lý không biên dịch được.

## 3. Quy tắc cần nhớ?

- Class con của sealed phải là `final`, `sealed` hoặc `non-sealed`.
- Khi nào chọn sealed thay enum: xem câu [Sealed interface hay enum](https://steelreed.com/interview/java-core/sealed-interface-vs-enum/).

## Câu hỏi nối tiếp

- **So với Visitor pattern?** `switch` đủ trường hợp thay được Visitor mà ngắn hơn nhiều.
- **Code cũ đã build gặp loại mới thì sao?** Ném `MatchException` lúc chạy.
- **Bẫy:** "Sealed chỉ để chặn kế thừa." Giá trị chính là compiler kiểm tra đủ mọi trường hợp.
