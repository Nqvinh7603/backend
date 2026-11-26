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

Functional interface là interface có đúng một abstract method (có thể thêm `default`/`static` method), nên một lambda hoặc method reference có thể đứng thay cho một instance của nó. `@FunctionalInterface` không bắt buộc nhưng giúp compiler báo lỗi nếu ai thêm abstract method thứ hai. Hay dùng nhất: `Function<T,R>`, `Predicate<T>`, `Consumer<T>`, `Supplier<T>`, `BiFunction`, `UnaryOperator`, cùng các bản primitive như `IntPredicate` để tránh boxing.

## Giải thích sâu

| Interface | Method | Ví dụ |
|---|---|---|
| `Function<T,R>` | `R apply(T)` | `map(User::getEmail)` |
| `Predicate<T>` | `boolean test(T)` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | `void accept(T)` | `forEach(log::info)` |
| `Supplier<T>` | `T get()` | `orElseGet(User::new)` |
| `Runnable`, `Callable<V>` | `run()`, `call()` | gửi task vào executor |

### Bốn loại method reference
```java
Function<String, Integer> parse = Integer::parseInt;     // static method
Consumer<String> print = System.out::println;            // method của object cụ thể
Function<User, String> name = User::getName;             // method của object bất kỳ (tham số đầu)
Supplier<List<String>> make = ArrayList::new;            // constructor
```

Dùng method reference khi lambda chỉ chuyển tiếp tham số sang một method có sẵn: ngắn hơn, đọc như mô tả ý đồ. Giữ lambda khi cần biến đổi tham số, có nhiều hơn một biểu thức, hoặc method reference gây mơ hồ (overload).

Lambda chỉ capture được biến local effectively final. Khác anonymous class, `this` trong lambda là object bao ngoài, và lambda được cài bằng `invokedynamic` nên không sinh file `.class` riêng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Vì sao biến capture phải effectively final?" → lambda nhận bản sao giá trị; cho sửa sẽ gây nhầm lẫn và race condition giữa các thread.
- Checked exception: các interface có sẵn không khai báo `throws`, nên phải bọc lại hoặc tự định nghĩa functional interface.
- Ghi điểm: kết hợp `Predicate.and/or/negate`, `Function.andThen/compose`, `Comparator.comparing(...).thenComparing(...)`.
- **Hiểu lầm thường gặp:** lambda chỉ là cú pháp rút gọn của anonymous class. Ngữ nghĩa `this` khác và cơ chế sinh code khác.
