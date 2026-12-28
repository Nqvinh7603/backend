---
title: "Generics giải quyết vấn đề gì? Generic class và generic method khác nhau thế nào?"
level: junior
access: pro
order: 610
subtopic: generics
tags: [generics, type-safety]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-type-erasure-limitations]
quiz:
  question: "So với `List` raw kèm cast tay, dùng `List<String>` mang lại gì chính?"
  options:
    - "Bytecode chạy nhanh hơn vì không còn lệnh cast"
    - "Lưu được primitive trực tiếp, như `List<int>`"
    - "Bắt lỗi sai kiểu lúc biên dịch thay vì `ClassCastException` lúc chạy"
    - "Giữ type argument lúc chạy nên `instanceof List<String>` dùng được"
  answer: 2
  why: "Generics là an toàn kiểu lúc biên dịch và bỏ cast tay; bytecode gần như giống hệt nên không nhanh hơn. Type parameter chỉ nhận kiểu tham chiếu."
  wrong:
    - "Sau type erasure compiler vẫn tự chèn cast, nên bytecode gần như giống hệt bản raw."
    - "Type argument phải là kiểu tham chiếu; `List<int>` không biên dịch được, phải dùng `List<Integer>`."
    - "Type argument bị xoá sau khi biên dịch, nên lúc chạy chỉ kiểm tra được `List`, không phân biệt được `List<String>`."
---

## Trả lời ngắn

Generics cho bạn ghi kiểu vào ngoặc nhọn, như `List<String>`, để compiler kiểm giúp. Sai kiểu thì không biên dịch được, và khỏi cast tay.

```mermaid
flowchart TD
  R["Raw List chứa Object"] -->|"get rồi cast tay"| E["ClassCastException<br/>lúc runtime"]
  G["List of String"] -->|"add(42)"| C["Lỗi compile<br/>chặn ngay"]
  G -->|"get"| S["Ra String<br/>không cần cast"]
```

**3 ý phải nói:**

1. Mục đích là an toàn kiểu, không giúp chạy nhanh.
2. Generic class gắn kiểu với object, generic method với lần gọi.
3. Có `List<Integer>`, không có `List<int>`.

## 1. Generics bắt lỗi sai kiểu lúc biên dịch

`raw.add(42)` biên dịch được và chạy không báo lỗi. Lỗi chỉ hiện ra ở dòng `get`, có khi nằm trong một file khác hẳn, nơi ai đó cast ra `String`.

```java
List raw = new ArrayList();
raw.add(42);
String s = (String) raw.get(0); // ClassCastException lúc chạy
List<String> names = new ArrayList<>();
names.add(42);                  // lỗi ngay lúc biên dịch
```

Với `List<String>`, dòng `add(42)` bị IDE báo lỗi ngay. Biên dịch xong, compiler xoá phần `<String>` và tự chèn cast vào chỗ `get` (type erasure). Bytecode vì thế gần giống bản raw, và lúc chạy không còn phân biệt được `List<String>` với `List<Integer>`.

## 2. Generic class khác generic method thế nào

```java
class Box<T> { T value; }                         // kiểu gắn với object
static <T extends Comparable<T>> T max(T a, T b) { // kiểu gắn với lần gọi
    return a.compareTo(b) >= 0 ? a : b;
}
```

Khai `Box<String> b` thì `b.value` luôn là `String`, mọi method của `Box` dùng chung kiểu đó. Còn `max` chọn lại kiểu ở từng lần gọi: `max(3, 7)` thì `T` là `Integer`, dòng sau `max("a", "b")` thì `T` là `String`. Nhận ra generic method nhờ `<T ...>` đứng trước kiểu trả về.

Dự án Spring dùng generic class khắp nơi: `JpaRepository<User, Long>`, `Optional<T>`, `ResponseEntity<T>`.

## 3. `var` đi cùng `<>` suy ra `ArrayList<Object>`

`var list = new ArrayList<>()` không cho compiler manh mối nào, nên nó chọn `ArrayList<Object>` và bỏ gì vào cũng nhận. Đã dùng `var` thì ghi kiểu ở vế phải: `new ArrayList<String>()`.

## Câu hỏi nối tiếp

- **`<T extends Number>` để làm gì?** Giới hạn kiểu để gọi được method của `Number`, như `doubleValue()`.
- **Đặt tên `T`, `E`, `K`, `V` thế nào?** `T` là kiểu, `E` là phần tử, `K` và `V` là khoá và giá trị.
- **Bẫy:** Trả lời "generics giúp chạy nhanh hơn" là lạc đề. Nó làm xong việc lúc biên dịch, còn `List<Integer>` vẫn phải bọc từng số thành object.
