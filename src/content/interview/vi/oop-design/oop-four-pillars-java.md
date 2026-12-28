---
title: "Bốn tính chất của OOP là gì? Java có đa kế thừa không?"
level: junior
access: free
order: 120
subtopic: oop-basics
tags: [oop, inheritance, polymorphism]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [overloading-vs-overriding-dispatch, composition-over-inheritance, abstract-class-vs-interface]
quiz:
  question: "Class `Account` có field `private balance` cùng `getBalance()` và `setBalance()` public. Về đóng gói, nhận xét nào đúng?"
  options:
    - "Đóng gói tốt, vì field đã là `private`"
    - "Đóng gói tốt, vì mọi truy cập đều đi qua method"
    - "Đóng gói chỉ cần khi class có lớp con kế thừa"
    - "Đóng gói yếu: ai cũng set số dư tuỳ ý, nên lộ hành vi như `deposit()`"
  answer: 3
  why: "Đóng gói là giấu state và chỉ lộ hành vi giữ được quy tắc, không phải getter/setter cho mọi field. `setBalance` public cho phép bỏ qua mọi kiểm tra."
  wrong:
    - "`private` mà kèm `setBalance()` public thì ai cũng ghi được số dư, chẳng khác field public là mấy."
    - "Đi qua method chỉ có ích khi method giữ quy tắc; `setBalance()` nhận mọi giá trị, kể cả số âm."
    - "Đóng gói bảo vệ state khỏi mọi code gọi bên ngoài, không liên quan tới việc class có lớp con hay không."
---

## Trả lời ngắn

Bốn tính chất là đóng gói, trừu tượng, kế thừa và đa hình. Một class chỉ `extends` được một class, nhưng implement được nhiều interface.

| Tính chất | Làm gì | Từ khoá Java |
|---|---|---|
| Đóng gói | giấu state, chỉ lộ hành vi | `private` |
| Trừu tượng | lộ "làm gì", giấu "làm thế nào" | `interface`, `abstract` |
| Kế thừa | tái dùng và mở rộng lớp cha | `extends`, `super` |
| Đa hình | một lời gọi, hành vi theo object thật | override, `@Override` |

**3 ý phải nói:**

1. Đóng gói là lộ hành vi, giấu state.
2. Một class cha, nhiều interface.
3. Spring dùng nhiều nhất đa hình qua interface.

## 1. Rút 500.000 khi số dư còn 300.000

`withdraw` so số dư trước, thiếu thì ném exception, tài khoản giữ nguyên.

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be positive");
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);   // quy tắc luôn được giữ
    }
}
```

Giờ thêm `setBalance()` public thì ai cũng ghi được số dư bất kỳ, kể cả số âm, và hai dòng kiểm tra thành vô ích. Muốn cộng tiền thì viết `deposit()`.

## 2. Ba tính chất còn lại trong một app Spring

Service thanh toán gọi interface `PaymentGateway`, không biết phía sau là VNPay hay Stripe: đó là trừu tượng. Kế thừa hay gặp ở entity, lấy `createdAt`, `updatedAt` từ `AbstractAuditableEntity`.

Đa hình thì nhìn vào vòng lặp qua `List<Notifier>`: cùng gọi `send(message)`, bản Email gửi email, bản SMS gửi tin nhắn.

## 3. Hai interface cùng có một `default` method

Java không cho `extends` hai class, để tránh hai lớp cha có state trùng tên (diamond problem). Interface không giữ state của object nên implement bao nhiêu cũng được.

Nếu `A` và `B` cùng có `default void m()`, class implement cả hai phải tự override `m()`. Muốn dùng bản của `A` thì gọi `A.super.m()`.

## Câu hỏi nối tiếp

- **Đa hình có mấy loại?** Overloading (compiler chọn) và overriding (JVM chọn lúc chạy); phỏng vấn thường hỏi loại sau.
- **Trả lời sao cho ghi điểm?** Lấy ví dụ từ dự án thật thay vì `Animal`/`Dog`.
- **Bẫy:** Sinh getter/setter cho mọi field rồi gọi đó là đóng gói thì mất điểm, vì chẳng khác field `public`.
