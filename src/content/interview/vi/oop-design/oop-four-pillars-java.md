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

Bốn tính chất: **đóng gói**, **trừu tượng**, **kế thừa**, **đa hình**. Java **chỉ cho `extends` một class** nhưng **implement được nhiều interface**.

| Tính chất | Làm gì | Từ khoá Java |
|---|---|---|
| Đóng gói | giấu state, chỉ lộ hành vi | `private` |
| Trừu tượng | lộ "làm gì", giấu "làm thế nào" | `interface`, `abstract` |
| Kế thừa | tái dùng và mở rộng lớp cha | `extends`, `super` |
| Đa hình | một lời gọi, hành vi theo object thật | override, `@Override` |

**3 ý phải nói:**

1. Đóng gói là lộ hành vi, không phải getter/setter.
2. Một class cha, nhiều interface.
3. Đa hình qua interface dùng nhiều nhất trong Spring.

## 1. Đóng gói đúng nghĩa là gì?

Giống máy ATM: bạn bấm "rút tiền", máy tự kiểm tra số dư; bạn không được mở két ra tự lấy.

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);   // quy tắc luôn được giữ
    }
}
```

`setBalance()` public cho mọi người thì chẳng khác field `public`.

## 2. Mỗi tính chất trong backend trông thế nào?

- **Trừu tượng**: interface `PaymentGateway`, service không biết VNPay hay Stripe.
- **Kế thừa**: `AbstractAuditableEntity` chứa `createdAt`, `updatedAt` dùng chung.
- **Đa hình**: `List<Notifier>` gồm Email, SMS; gọi `notify()` thì mỗi cái tự chạy bản của mình.

## 3. Java có đa kế thừa không?

- **Class**: không, chỉ `extends` một, để tránh hai lớp cha cùng có state trùng tên (diamond problem).
- **Interface**: implement nhiều; `default` method cho kế thừa hành vi nhưng không có state.
- Trùng default method: class phải override và chọn `A.super.m()`.

## Câu hỏi nối tiếp

- **Đa hình có mấy loại?** Overloading (compiler chọn) và overriding (JVM chọn lúc chạy); phỏng vấn thường hỏi loại sau.
- **Trả lời sao cho ghi điểm?** Ví dụ thật từ dự án thay vì `Animal`/`Dog`.
- **Bẫy:** "Getter/setter cho mọi field là đóng gói." Đó chỉ là field public đi đường vòng.
