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

Các giá trị cùng dạng dữ liệu thì dùng enum. Mỗi loại có dữ liệu riêng thì dùng sealed interface kèm record.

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

## 1. Hằng enum là object dùng chung cho mọi đơn hàng

`OrderStatus.PAID` chỉ có một object trong JVM và mọi đơn đã trả tiền đều trỏ vào nó. Trạng thái không cần thêm gì ngoài cái tên nên enum là đủ.

Thông tin thanh toán thì khác. Đặt token thẻ vào field của hằng `CARD` thì khách sau ghi đè khách trước. Mỗi lần thanh toán cần một object riêng, và `Card` với `BankTransfer` lại cần những field khác nhau. Chỗ này chọn sealed + record.

## 2. Tính phí bằng `switch` trên `Payment`

```java
sealed interface Payment permits Card, BankTransfer, Wallet {}
record Card(String token, BigDecimal amount) implements Payment {}
record BankTransfer(String iban, BigDecimal amount) implements Payment {}
record Wallet(String walletId, BigDecimal amount) implements Payment {}
BigDecimal fee(Payment p) {
    return switch (p) { case Card c -> c.amount().multiply(RATE);
        case BankTransfer b -> FLAT_FEE; case Wallet w -> BigDecimal.ZERO; };
}
```

Trong mỗi case bạn có đúng kiểu, nên không phải ép kiểu hay kiểm field `null`. `switch` expression trên enum cũng bắt đủ case, vì vậy điểm quyết định là dữ liệu đi kèm.

## 3. Thay chuỗi if/else theo loại

Xem phần nào hay thay đổi rồi chọn:

- Loại mới xuất hiện đều, thao tác ít: đưa method vào từng class (đa hình).
- Loại mới đến từ module khác: đăng ký vào `Map<Type, Handler>`.
- Loại cố định, thao tác nhiều (tính phí, in hoá đơn, đối soát): sealed + `switch`.

## Câu hỏi nối tiếp

- **Thấy if/else là refactor ngay?** Không. Ba nhánh đơn giản dễ đọc hơn một interface kèm ba class.
- **Sealed mô tả kết quả được không?** Được, `Success | Failure` thay cho class có cờ `type` và nhiều field `null`.
- **Bẫy:** Đổi hết enum sang sealed thì mất `values()`, `EnumMap` và cách lưu một cột trong DB, mà `OrderStatus` không được lợi gì.
