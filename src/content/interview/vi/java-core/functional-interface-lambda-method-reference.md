---
title: "Functional interface là gì? Lambda và method reference dùng khi nào?"
level: junior
access: pro
order: 710
subtopic: lambda-streams
tags: [lambda, functional-interface]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, java-optional-best-practices]
quiz:
  question: "`interface Task { void run(); default void log() {} static Task noop() { return () -> {}; } }` có gán lambda cho `Task` được không?"
  options:
    - "Được: chỉ có một abstract method, `default` và `static` không tính"
    - "Không: functional interface không được có method `default`"
    - "Chỉ được khi gắn thêm `@FunctionalInterface`"
    - "Không: phải có đúng một method, tính cả `static`"
  answer: 0
  why: "Functional interface chỉ cần đúng một abstract method; `default` và `static` có bao nhiêu cũng được. `@FunctionalInterface` chỉ nhờ compiler kiểm tra, không bắt buộc."
  wrong:
    - "Method `default` đã có thân nên không tính là abstract; `Comparator` cũng có nhiều method `default`."
    - "`@FunctionalInterface` chỉ nhờ compiler kiểm tra; không gắn thì lambda vẫn gán được."
    - "Chỉ đếm abstract method; `static` có thân sẵn và gọi qua tên interface nên không tính."
---

## Trả lời ngắn

Functional interface là interface có đúng một method chưa cài (abstract), nên viết một lambda là đủ để cài nó.

```mermaid
flowchart TD
  A["Functional interface<br/>đúng 1 abstract method"] --> B["Lambda chỉ gọi lại<br/>method có sẵn?"]
  B -->|"có"| C["Method reference<br/>User::getName"]
  B -->|"không: biến đổi, nhiều lệnh"| D["Lambda"]
```

**3 ý phải nói:**

1. Có thêm method `default`, `static` vẫn được.
2. Hay gặp: `Function`, `Predicate`, `Consumer`, `Supplier`.
3. Lambda chỉ gọi lại method có sẵn thì viết `User::getName`.

## 1. Lambda cài method abstract của functional interface

Viết `orders.stream().filter(o -> o.isPaid())` thì `filter` đang chờ một `Predicate<Order>`. Interface này có đúng một method abstract là `test`, nên compiler biết ngay đoạn `o -> o.isPaid()` là thân của `test`. Có hai method abstract thì nó không biết bạn đang viết cái nào, và báo lỗi.

Method `default` và `static` đã có thân nên không tính. `Predicate` có cả `and`, `or`, `negate` mà vẫn nhận lambda.

Bốn interface gặp hằng ngày:

| Interface | Nhận vào → trả ra | Ví dụ |
|---|---|---|
| `Function<T,R>` | T → R | `map(User::getEmail)` |
| `Predicate<T>` | T → `boolean` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | T → không gì | `forEach(log::info)` |
| `Supplier<T>` | không gì → T | `orElseGet(User::new)` |

## 2. Khi nào dùng method reference thay lambda

```java
Runnable r = () -> log.info("hi");               // không tham số
Function<String, Integer> len = s -> s.length(); // một tham số
BinaryOperator<Integer> add = (a, b) -> a + b;   // hai tham số
Function<String, Integer> len2 = String::length; // method reference
```

Dòng hai và dòng bốn làm cùng một việc. Khi lambda chỉ chuyển tham số sang một method có sẵn, dùng method reference: đọc tên method là hiểu, khỏi đặt tên biến. Cần biến đổi thêm hay viết nhiều lệnh thì để lambda. Lambda dài quá ba bốn dòng thì tách thành method có tên, rồi trỏ tới nó.

## Câu hỏi nối tiếp

- **`@FunctionalInterface` để làm gì?** Nhờ compiler báo lỗi nếu ai thêm method abstract thứ hai. Không gắn thì lambda vẫn chạy.
- **Comparator `(a, b) -> a - b` có sao không?** Phép trừ có thể tràn số: `Integer.MIN_VALUE - 1` ra số dương. Dùng `Comparator.comparingInt`.
- **Bẫy:** Đổi anonymous class sang lambda mà bên trong có `this` là đổi nghĩa code. Trong lambda, `this` là object của class bao ngoài.
