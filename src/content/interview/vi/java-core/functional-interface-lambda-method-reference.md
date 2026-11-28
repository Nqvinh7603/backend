---
title: "Functional interface là gì? Lambda và method reference dùng khi nào?"
level: junior
access: free
order: 1010
tags: [lambda, functional-interface]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, java-optional-best-practices]
---

## Trả lời ngắn

**Functional interface** là interface có **đúng một abstract method**, nên một **lambda** hoặc **method reference** có thể đứng thay cho nó. Dùng method reference khi lambda chỉ chuyển tham số sang một method có sẵn; còn lại dùng lambda.

## 1. Functional interface là gì?

Interface có đúng một abstract method. Được thêm `default` và `static` method thoải mái.

- **`@FunctionalInterface`**: không bắt buộc, nhưng compiler báo lỗi nếu ai thêm abstract method thứ hai.
- **Bản primitive** như `IntPredicate`, `ToLongFunction`: tránh boxing (đóng gói `int` thành `Integer`).

## 2. Những interface nào hay dùng nhất?

| Interface | Method | Ví dụ |
|---|---|---|
| `Function<T,R>` | `R apply(T)` | `map(User::getEmail)` |
| `Predicate<T>` | `boolean test(T)` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | `void accept(T)` | `forEach(log::info)` |
| `Supplier<T>` | `T get()` | `orElseGet(User::new)` |
| `Runnable`, `Callable<V>` | `run()`, `call()` | gửi task vào executor |

Thêm: `BiFunction`, `UnaryOperator`.

## 3. Có mấy loại method reference?

```java
Function<String, Integer> parse = Integer::parseInt;   // static method
Consumer<String> print = System.out::println;          // method của một object cụ thể
Function<User, String> name = User::getName;           // method của object bất kỳ (tham số đầu)
Supplier<List<String>> make = ArrayList::new;          // constructor
```

## 4. Khi nào lambda, khi nào method reference?

- **Method reference**: lambda chỉ chuyển tiếp tham số sang method có sẵn. Ngắn hơn, đọc như mô tả ý đồ.
- **Lambda**: cần biến đổi tham số, có nhiều hơn một biểu thức, hoặc method reference bị mơ hồ do overload.

## 5. Lambda khác anonymous class ở đâu?

| Tiêu chí | Lambda | Anonymous class |
|---|---|---|
| `this` | object bao ngoài | chính anonymous class |
| Sinh code | `invokedynamic`, không có file `.class` riêng | file `Outer$1.class` |
| Biến local capture | phải effectively final | phải effectively final |

## Tóm tắt

- Functional interface = đúng một abstract method.
- Năm cái hay gặp: `Function`, `Predicate`, `Consumer`, `Supplier`, `Runnable`/`Callable`.
- Bốn loại method reference: static, object cụ thể, object bất kỳ, constructor.
- Lambda chỉ capture biến effectively final; `this` là object bao ngoài.

## Câu hỏi nối tiếp

- **Vì sao biến capture phải effectively final?** Lambda nhận bản sao giá trị; cho sửa sẽ gây nhầm lẫn và race condition giữa các thread.
- **Lambda ném checked exception được không?** Interface có sẵn không khai báo `throws`, nên phải bọc lại hoặc tự định nghĩa functional interface.
- **Ghép nhiều hàm thế nào?** `Predicate.and/or/negate`, `Function.andThen/compose`, `Comparator.comparing(...).thenComparing(...)`.
- **Bẫy:** "Lambda chỉ là cú pháp rút gọn của anonymous class." Ngữ nghĩa `this` và cơ chế sinh code đều khác.
