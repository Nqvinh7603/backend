---
title: "Khi nào chọn sealed interface cộng record thay vì enum? Refactor chuỗi if/else theo \"loại\" thế nào?"
level: senior
access: pro
order: 470
subtopic: classes-enums-records
tags: [sealed, enum, refactoring]
posts: [enum-va-nested-class, toan-tu-va-re-nhanh-java, abstract-class-va-interface]
related: [java-enum-basics, sealed-interface-pattern-matching-switch, java-immutable-class-design]
quiz:
  question: "Thanh toán là `Card(number, expiry)`, `BankTransfer(iban)` hoặc `Wallet(provider)`. Vì sao sealed interface + record hợp hơn enum?"
  options:
    - "Mỗi biến thể có dữ liệu riêng; hằng enum là singleton cùng dạng"
    - "Enum không dùng được trong `switch` exhaustive như sealed"
    - "Record chạy nhanh hơn enum vì không có `ordinal()`"
    - "Enum không lưu được vào DB, còn record thì được"
  answer: 0
  why: "Enum hợp khi mọi giá trị cùng hình dạng và là singleton cố định; ở đây mỗi lần thanh toán mang dữ liệu khác nhau. Switch trên enum cũng exhaustive, nên đó không phải lý do."
---

## Trả lời ngắn

**Enum** hợp khi mọi giá trị **cùng hình dạng dữ liệu** và là singleton cố định; **sealed interface + record** hợp khi **mỗi biến thể mang dữ liệu khác nhau**. Chuỗi if/else theo "loại" thì refactor bằng **đa hình**, **`Map` loại → handler**, hoặc **sealed + switch exhaustive**.

```mermaid
flowchart TD
  Q["Các giá trị cùng dữ liệu?"] -->|"có, tập cố định"| E["enum, ví dụ OrderStatus"]
  Q -->|"mỗi loại dữ liệu riêng"| S["sealed + record"]
  S -->|"tập đóng, nhiều thao tác"| W["switch exhaustive"]
  Q -->|"loại mới thêm thường xuyên"| M["đa hình hoặc Map handler"]
```

**3 ý phải nói:**

1. **Enum**: mọi giá trị **cùng hình dạng dữ liệu**, singleton cố định, dễ lưu DB và serialize, có sẵn `values()`.
2. **Sealed + record**: **mỗi biến thể dữ liệu riêng**, nhiều instance; switch **exhaustive**, thêm biến thể thì **compiler chỉ mọi chỗ cần sửa**.
3. Refactor if/else theo loại: **đa hình**, **`Map` loại → handler**, hoặc **sealed + switch**; chọn theo hướng hay mở rộng: thêm loại hay thêm thao tác (**expression problem**).

## 1. Enum hay sealed + record?

| Tiêu chí | Enum | Sealed + record |
|---|---|---|
| Dữ liệu mỗi giá trị | chung field | riêng từng biến thể |
| Số instance | một mỗi hằng | nhiều |
| Lưu DB, serialize | dễ | cần `@JsonTypeInfo`/`@JsonSubTypes` |
| Liệt kê | `values()` | không có sẵn |
| Ví dụ | `OrderStatus` | `CardPayment`, `BankTransfer`, `Wallet` |

## 2. Sealed + record trông thế nào?

```java
sealed interface Payment permits CardPayment, BankTransfer, Wallet {}
record CardPayment(String cardToken, BigDecimal amount) implements Payment {}
record BankTransfer(String bankCode, String account, BigDecimal amount) implements Payment {}
record Wallet(String walletId, BigDecimal amount) implements Payment {}

BigDecimal fee(Payment p) {
    return switch (p) {
        case CardPayment c when c.amount().compareTo(LIMIT) > 0 -> c.amount().multiply(RATE_HIGH);
        case CardPayment c -> c.amount().multiply(RATE);
        case BankTransfer b -> FLAT_FEE;
        case Wallet w -> BigDecimal.ZERO;
    };   // thêm biến thể vào permits: mọi switch chưa xử lý báo lỗi biên dịch
}
```

## 3. Refactor chuỗi if/else theo "loại" thế nào?

Mục tiêu: **thêm loại mới mà không sửa code cũ**, hoặc ít nhất compiler chỉ chỗ cần sửa.

| Cách | Hợp khi | Đánh đổi |
|---|---|---|
| Đa hình (method trên từng loại) | hành vi gắn chặt với dữ liệu | logic rải trong nhiều class |
| `Map<Type, Handler>` / Spring inject `List<Handler>` | loại mới thêm thường xuyên, có thể từ module khác | không kiểm tra đủ lúc biên dịch |
| Sealed + switch exhaustive | tập biến thể đóng, nhiều thao tác trên cùng dữ liệu | thêm biến thể phải sửa mọi switch (compiler chỉ chỗ) |

## 4. Expression problem là gì?

Bài toán kinh điển về hai hướng mở rộng:
- **Đa hình**: dễ thêm loại, khó thêm thao tác.
- **Sealed + switch**: dễ thêm thao tác, thêm loại thì compiler buộc cập nhật.

## Câu hỏi nối tiếp

- **Sealed type giúp mô tả domain thế nào?** Kết quả `Success | Failure`, lệnh của state machine, thay cho class nhiều field nullable kèm cờ `type`.
- **Có nên refactor ngay khi thấy if/else?** Không; 3 nhánh đơn giản vẫn dễ đọc hơn một framework strategy.
- **Bẫy:** "Sealed interface thay thế enum." Hai thứ bổ sung nhau; enum vẫn tốt nhất cho tập hằng không mang dữ liệu riêng.
