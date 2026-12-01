---
title: "Functional interface là gì? Lambda và method reference dùng khi nào?"
level: junior
access: free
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
---

## Trả lời ngắn

**Functional interface** là interface có **đúng một abstract method**, nên một **lambda** hoặc **method reference** đứng thay được cho nó. Lambda chỉ chuyển tham số sang method có sẵn thì dùng method reference; còn lại dùng lambda.

```mermaid
flowchart TD
  A["Functional interface<br/>đúng 1 abstract method"] --> B["Lambda chỉ gọi lại<br/>method có sẵn?"]
  B -->|"có"| C["Method reference<br/>User::getName"]
  B -->|"không: biến đổi, nhiều lệnh"| D["Lambda"]
```

**3 ý phải nói:**

1. **Functional interface** = đúng **một abstract method** (`default`/`static` thoải mái); `@FunctionalInterface` để compiler chặn method thứ hai.
2. Năm cái hay gặp: **`Function`, `Predicate`, `Consumer`, `Supplier`, `Runnable`/`Callable`**; method reference có bốn loại: static, object cụ thể, object bất kỳ, constructor.
3. Lambda chỉ capture biến **effectively final**, và **`this`** trong lambda là object bao ngoài (khác anonymous class).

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

Thêm: `BiFunction` (hai đầu vào), `UnaryOperator<T>` (T → T), `BinaryOperator<T>` (T, T → T, dùng trong `reduce`).

## 3. Viết lambda thế nào cho đúng cú pháp?

```java
Runnable r = () -> log.info("hi");               // không tham số: bắt buộc ()
Function<String, Integer> len = s -> s.length(); // một tham số: () tuỳ chọn
BinaryOperator<Integer> add = (a, b) -> a + b;   // nhiều tham số: bắt buộc ()
Function<Integer, Integer> f = x -> {            // nhiều lệnh: cần {} và return
    int y = x * 2;
    return y + 1;
};
```

Một biểu thức thì tự trả về, không viết `return`. Khai báo kiểu tham số thì phải khai báo cho tất cả (hoặc dùng `var` cho tất cả, Java 11+).

## 4. Có mấy loại method reference?

```java
Function<String, Integer> parse = Integer::parseInt;   // static method
Consumer<String> print = System.out::println;          // method của một object cụ thể
Function<User, String> name = User::getName;           // method của object bất kỳ (tham số đầu)
Supplier<List<String>> make = ArrayList::new;          // constructor
```

## 5. Khi nào lambda, khi nào method reference?

- **Method reference**: lambda chỉ chuyển tiếp tham số sang method có sẵn. Ngắn hơn, đọc như mô tả ý đồ.
- **Lambda**: cần biến đổi tham số, có nhiều hơn một biểu thức, hoặc method reference bị mơ hồ do overload.

## Câu hỏi nối tiếp

- **Vì sao biến capture phải effectively final?** Lambda nhận bản sao giá trị; cho sửa sẽ gây nhầm lẫn và race condition giữa các thread.
- **Lambda ném checked exception được không?** Interface có sẵn không khai báo `throws`, nên phải bọc lại hoặc tự định nghĩa functional interface.
- **Ghép nhiều hàm thế nào?** `Predicate.and/or/negate`, `Function.andThen/compose`, `Comparator.comparing(...).thenComparing(...)`.
- **`(a, b) -> a.getAge() - b.getAge()` làm comparator có sao không?** Phép trừ có thể tràn số với giá trị lớn hoặc âm; dùng `Comparator.comparingInt(User::getAge)`.
- **Bẫy:** "Lambda chỉ là cú pháp rút gọn của anonymous class." Ngữ nghĩa `this` và cơ chế sinh code đều khác.

::::deep[Lambda khác anonymous class ở đâu]
| Tiêu chí | Lambda | Anonymous class |
|---|---|---|
| `this` | object bao ngoài | chính anonymous class |
| Sinh code | `invokedynamic`, không có file `.class` riêng | file `Outer$1.class` |
| Biến local capture | phải effectively final | phải effectively final |
::::
