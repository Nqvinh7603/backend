---
title: "Khi nào chọn sealed interface cộng record thay vì enum? Refactor chuỗi if/else theo \"loại\" thế nào?"
level: senior
access: pro
order: 330
tags: [sealed, enum, refactoring]
posts: [enum-va-nested-class, toan-tu-va-re-nhanh-java, abstract-class-va-interface]
related: [java-enum-basics, java-switch-expression-exhaustiveness, java-immutable-class-design]
---

## Trả lời ngắn

Enum hợp khi mọi giá trị có cùng hình dạng dữ liệu và là singleton cố định (trạng thái đơn hàng, loại tiền tệ). Sealed interface cộng record hợp khi mỗi biến thể mang dữ liệu khác nhau và có nhiều instance (`CardPayment(cardToken)`, `BankTransfer(bankCode, account)`, `Wallet(walletId)`). Cả hai đều cho compiler kiểm tra đủ trường hợp trong switch. Với chuỗi if/else theo "loại" ngày càng dài, mục tiêu là thêm loại mới mà không sửa code cũ: dùng đa hình, `Map` từ loại tới handler (strategy), hoặc sealed type kèm switch exhaustive.

## Giải thích sâu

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
    };   // thêm biến thể mới vào permits: mọi switch chưa xử lý báo lỗi biên dịch
}
```

### Chọn hướng refactor

| Cách | Hợp khi | Đánh đổi |
|---|---|---|
| Đa hình (method trên từng loại) | Hành vi gắn chặt với dữ liệu | Logic rải trong nhiều class |
| `Map<Type, Handler>` / Spring inject `List<Handler>` | Loại mới thêm thường xuyên, có thể từ module khác | Không có kiểm tra đủ lúc biên dịch |
| Sealed + switch exhaustive | Tập biến thể đóng, nhiều thao tác khác nhau trên cùng dữ liệu | Thêm biến thể phải sửa mọi switch (nhưng compiler chỉ chỗ) |

Đây là bài toán expression problem: đa hình dễ thêm loại, khó thêm thao tác; sealed + switch dễ thêm thao tác, thêm loại thì compiler buộc bạn cập nhật.

Enum có hạn chế: không mang dữ liệu khác nhau theo từng lần dùng, mọi hằng chung field. Ngược lại, enum dễ lưu DB, serialize, liệt kê bằng `values()`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: sealed type thể hiện domain rõ (kết quả `Success | Failure`, lệnh của state machine), thay cho class có nhiều field nullable kèm cờ `type`.
- Serialize sealed hierarchy ra JSON cần `@JsonTypeInfo`/`@JsonSubTypes`; nêu được điều này cho thấy kinh nghiệm thực tế.
- Không refactor sớm: 3 nhánh if/else đơn giản đọc vẫn dễ hơn một framework strategy.
- **Hiểu lầm thường gặp:** "Sealed interface thay thế enum". Hai thứ bổ sung nhau, enum vẫn tốt nhất cho tập hằng không mang dữ liệu riêng.
