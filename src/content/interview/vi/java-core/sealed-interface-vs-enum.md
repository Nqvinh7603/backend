---
title: "Khi nào chọn sealed interface cộng record thay vì enum? Refactor chuỗi if/else theo \"loại\" thế nào?"
level: senior
access: pro_only
order: 470
subtopic: classes-enums-records
tier: extended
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
  wrong:
    - "`switch` expression trên enum cũng exhaustive, nên đó không phải điểm khác biệt."
    - "Tốc độ không phải lý do, và `ordinal()` chỉ đọc một field `int`; khác biệt nằm ở hình dạng dữ liệu."
    - "Enum lưu DB rất bình thường, ví dụ `@Enumerated(EnumType.STRING)`; record mới là thứ khó làm entity."
---

## Trả lời ngắn

**Enum** hợp khi mọi giá trị **cùng dạng dữ liệu** (trạng thái đơn). **Sealed interface + record** hợp khi **mỗi loại có dữ liệu riêng** (kiểu thanh toán).

```mermaid
flowchart TD
  Q["Các giá trị cùng dữ liệu?"] -->|"có, tập cố định"| E["enum, ví dụ OrderStatus"]
  Q -->|"mỗi loại dữ liệu riêng"| S["sealed + record"]
  S -->|"tập đóng, nhiều thao tác"| W["switch exhaustive"]
  Q -->|"loại mới thêm thường xuyên"| M["đa hình hoặc Map handler"]
```

**3 ý phải nói:**

1. Enum: tập hằng cố định, dễ lưu database.
2. Sealed + record: mỗi loại field riêng.
3. Thêm loại mới, compiler chỉ chỗ cần sửa.

## 1. Chọn cái nào?

Enum giống bảng màu cố định chỉ có tên; sealed + record giống các loại thẻ thanh toán, mỗi loại ghi thông tin khác nhau.

| | Enum | Sealed + record |
|---|---|---|
| Dữ liệu | chung field | riêng từng loại |
| Số object | một mỗi hằng | nhiều |
| Ví dụ | `OrderStatus` | `Card`, `BankTransfer`, `Wallet` |

## 2. Sealed + record trông thế nào?

```java
sealed interface Payment permits Card, BankTransfer, Wallet {}
record Card(String token, BigDecimal amount) implements Payment {}
record Wallet(String walletId, BigDecimal amount) implements Payment {}
BigDecimal fee(Payment p) {
    return switch (p) { case Card c -> c.amount().multiply(RATE);
        case BankTransfer b -> FLAT_FEE; case Wallet w -> BigDecimal.ZERO; };
}
```

## 3. Refactor chuỗi if/else theo "loại" thế nào?

- **Đa hình**: mỗi loại tự có method; dễ thêm loại mới.
- **`Map<Type, Handler>`**: loại mới thêm thường xuyên, từ module khác.
- **Sealed + switch**: tập loại cố định, nhiều thao tác trên cùng dữ liệu.

## Câu hỏi nối tiếp

- **Thấy if/else là refactor ngay?** Không; 3 nhánh đơn giản vẫn dễ đọc hơn cả một bộ khung strategy.
- **Sealed dùng mô tả kết quả được không?** Được: `Success | Failure` thay cho class nhiều field `null` kèm cờ `type`.
- **Bẫy:** "Sealed interface thay thế enum." Hai thứ bổ sung nhau; enum vẫn tốt nhất cho tập hằng không có dữ liệu riêng.
