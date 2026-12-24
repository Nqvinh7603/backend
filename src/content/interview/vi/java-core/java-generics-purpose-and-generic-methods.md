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

Generics cho phép **ghi kiểu trong ngoặc nhọn** (`List<String>`) để compiler kiểm tra: bỏ ép kiểu tay, lỗi lộ ra **sớm** thay vì lúc chạy.

```mermaid
flowchart TD
  R["Raw List chứa Object"] -->|"get rồi cast tay"| E["ClassCastException<br/>lúc runtime"]
  G["List of String"] -->|"add(42)"| C["Lỗi compile<br/>chặn ngay"]
  G -->|"get"| S["Ra String<br/>không cần cast"]
```

**3 ý phải nói:**

1. Mục đích là an toàn kiểu, không phải chạy nhanh.
2. Generic class gắn kiểu với object, generic method với lần gọi.
3. Có `List<Integer>`, không có `List<int>`.

## 1. Trước khi có generics thì sao?

Giống hộp không dán nhãn: bỏ gì vào cũng được, lúc lấy ra mới biết sai.

```java
List raw = new ArrayList();
raw.add(42);
String s = (String) raw.get(0); // ClassCastException lúc chạy
List<String> names = new ArrayList<>();
names.add(42);                  // lỗi ngay lúc biên dịch
```

## 2. Generic class và generic method khác gì?

```java
class Box<T> { T value; }                         // kiểu gắn với object
static <T extends Comparable<T>> T max(T a, T b) { // kiểu gắn với lần gọi
    return a.compareTo(b) >= 0 ? a : b;
}
```

Ví dụ hay gặp: `JpaRepository<User, Long>`, `Optional<T>`, `ResponseEntity<T>`.

## 3. `var` và `<>` có bẫy gì?

`var list = new ArrayList<>()` thành `ArrayList<Object>`; khi dùng `var` hãy ghi rõ `new ArrayList<String>()`.

## Câu hỏi nối tiếp

- **`<T extends Number>` để làm gì?** Giới hạn kiểu để gọi được method của `Number`, như `doubleValue()`.
- **Đặt tên `T`, `E`, `K`, `V` thế nào?** `T` là kiểu, `E` phần tử, `K`/`V` khoá và giá trị.
- **Bẫy:** "Generics làm code nhanh hơn." Bytecode gần như giống hệt; lợi ích là bắt lỗi sớm.
