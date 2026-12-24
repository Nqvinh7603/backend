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

**Functional interface** là interface có **đúng một method chưa cài** (abstract), nên một **lambda** viết ngắn gọn thay được cho nó.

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

## 1. Những interface nào hay dùng nhất?

Lambda giống tờ giấy ghi "việc cần làm" đưa cho người khác chạy sau.

| Interface | Nhận vào → trả ra | Ví dụ |
|---|---|---|
| `Function<T,R>` | T → R | `map(User::getEmail)` |
| `Predicate<T>` | T → `boolean` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | T → không gì | `forEach(log::info)` |
| `Supplier<T>` | không gì → T | `orElseGet(User::new)` |

## 2. Viết lambda thế nào?

```java
Runnable r = () -> log.info("hi");               // không tham số
Function<String, Integer> len = s -> s.length(); // một tham số
BinaryOperator<Integer> add = (a, b) -> a + b;   // hai tham số
Function<String, Integer> len2 = String::length; // method reference
```

## 3. Khi nào dùng method reference?

- Lambda chỉ chuyển tham số sang method có sẵn: dùng `Class::method`, ngắn và dễ đọc.
- Cần biến đổi hay nhiều lệnh: viết lambda.

## Câu hỏi nối tiếp

- **`@FunctionalInterface` để làm gì?** Nhờ compiler báo lỗi nếu ai thêm method abstract thứ hai.
- **Comparator `(a, b) -> a.getAge() - b.getAge()` có sao không?** Phép trừ có thể tràn số; dùng `Comparator.comparingInt(User::getAge)`.
- **Bẫy:** "Lambda chỉ là cách viết ngắn của anonymous class." `this` trong lambda là class bao ngoài, cách sinh code cũng khác.
