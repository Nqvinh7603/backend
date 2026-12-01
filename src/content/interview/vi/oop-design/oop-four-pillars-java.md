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
---

## Trả lời ngắn

Bốn tính chất: **đóng gói**, **trừu tượng**, **kế thừa**, **đa hình**. Java **chỉ cho `extends` một class** (tránh diamond problem về state) nhưng **một class implement được nhiều interface**.

| Tính chất | Làm gì | Từ khoá Java |
|---|---|---|
| Đóng gói | giấu state, chỉ lộ hành vi | `private` |
| Trừu tượng | lộ "làm gì", giấu "làm thế nào" | `interface`, `abstract` |
| Kế thừa | tái dùng và mở rộng lớp cha | `extends`, `super` |
| Đa hình | một lời gọi, hành vi theo object thật | override, `@Override` |

**3 ý phải nói:**

1. **Đóng gói** = lộ hành vi, **không phải getter/setter cho mọi field**.
2. Java: **một class cha, nhiều interface**; không đa kế thừa class để tránh **diamond problem** về state.
3. **Đa hình qua interface** là thứ dùng nhiều nhất trong Spring.

## 1. Mỗi tính chất trong backend trông thế nào?

| Tính chất | Ví dụ backend |
|---|---|
| Đóng gói | `Account` có `balance` `private`, chỉ đổi qua `withdraw(amount)` có kiểm tra số dư |
| Trừu tượng | interface `PaymentGateway`; service không biết VNPay hay Stripe |
| Kế thừa | `AbstractAuditableEntity` chứa `createdAt`, `updatedAt` |
| Đa hình | `List<Notifier>` gồm Email, SMS; gọi `notify()` cho từng cái |

## 2. Đóng gói đúng nghĩa là gì?

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;   // đóng gói
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);         // invariant luôn đúng
    }
}
```

**Không phải** "field private + getter/setter cho mọi field". Setter công khai cho mọi thứ phá invariant y như field `public`; đóng gói tốt là **lộ hành vi nghiệp vụ**.

## 3. Java có đa kế thừa không?

- **Class**: không, chỉ `extends` một.
- **Interface**: implement nhiều; từ Java 8 có `default` method nên kế thừa được nhiều **hành vi**, nhưng **không có state**.
- **Trùng default method**: class phải override và chọn `A.super.m()`.

## 4. Đa hình có mấy loại?

| Tiêu chí | Lúc biên dịch | Lúc chạy |
|---|---|---|
| Cơ chế | **overloading** (nạp chồng): cùng tên, khác tham số | **overriding** (ghi đè) qua kế thừa/interface |
| Ai quyết định | compiler, theo kiểu khai báo | JVM, theo object thực tế |
| Ví dụ | `fee(weight)` và `fee(weight, distance)` | `Notifier n = new SmsNotifier(); n.notify()` gọi bản SMS |

Khi nói "đa hình" trong phỏng vấn, người ta thường muốn nghe loại lúc chạy.

## 5. `super` dùng để làm gì?

- **`super(...)`**: gọi constructor cha. Trước Java 25 phải là dòng đầu; từ Java 25 được đặt trước nó các lệnh không dùng `this`.
- **`super.method()`**: gọi bản của cha, kể cả khi lớp con đã override.

## Câu hỏi nối tiếp

- **Đóng gói khác trừu tượng thế nào?** Đóng gói là cơ chế giấu; trừu tượng là thiết kế chọn cái gì để lộ.
- **Trả lời sao cho ghi điểm?** Ví dụ thật từ dự án thay vì `Animal`/`Dog`; nhắc "favor composition over inheritance".
- **Bẫy:** "Getter/setter cho mọi field là đóng gói." Đó chỉ là field public đi đường vòng.
