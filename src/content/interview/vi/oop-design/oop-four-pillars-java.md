---
title: "Bốn tính chất của OOP là gì? Java có đa kế thừa không?"
level: junior
access: free
order: 40
tags: [oop, inheritance, polymorphism]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [overloading-vs-overriding-dispatch, composition-over-inheritance, abstract-class-vs-interface]
---

## Trả lời ngắn

Bốn tính chất: đóng gói (giấu state, chỉ lộ hành vi), trừu tượng (lộ "làm gì", giấu "làm thế nào"), kế thừa (lớp con tái dùng và mở rộng lớp cha), đa hình (cùng một lời gọi, hành vi tuỳ object thực tế). Java không cho đa kế thừa class (chỉ `extends` một class) để tránh diamond problem về state, nhưng một class implement được nhiều interface. `super` dùng để gọi constructor hoặc method của lớp cha.

## Giải thích sâu

| Tính chất | Ví dụ backend |
|---|---|
| Đóng gói | `Account` có `balance` `private`, chỉ đổi qua `withdraw(amount)` kiểm tra số dư |
| Trừu tượng | `PaymentGateway` interface, service không biết VNPay hay Stripe |
| Kế thừa | `AbstractAuditableEntity` chứa `createdAt`, `updatedAt` |
| Đa hình | `List<Notifier>` gồm Email, SMS; gọi `notify()` cho từng cái |

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;   // đóng gói
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);         // invariant luôn đúng
    }
}
```

Đóng gói không phải "field private + getter/setter cho mọi field". Setter công khai cho mọi thứ phá invariant giống như field `public`; đóng gói tốt là lộ hành vi nghiệp vụ.

Về đa kế thừa: từ Java 8, interface có `default` method nên có thể kế thừa nhiều **hành vi**, nhưng không có state; nếu hai interface trùng default method, class phải override và chọn `A.super.m()`.

`super`: `super(...)` gọi constructor cha (trước Java 25 phải là dòng đầu; từ Java 25 được đặt trước nó các lệnh không dùng `this`), `super.method()` gọi bản của cha, kể cả khi lớp con đã override.

## Mẹo trả lời / Câu hỏi nối tiếp

- Cho ví dụ thật từ dự án thay vì `Animal`/`Dog` — ghi điểm hơn nhiều.
- Nối tiếp hay gặp: "Đóng gói khác trừu tượng thế nào?" Đóng gói là cơ chế giấu, trừu tượng là thiết kế chọn cái gì để lộ.
- Senior: nêu luôn "favor composition over inheritance" và đa hình qua interface là thứ dùng nhiều nhất trong Spring.
- **Hiểu lầm thường gặp:** "getter/setter cho mọi field là đóng gói". Đó chỉ là field public đi đường vòng.
