---
title: "final, finally và finalize khác nhau thế nào? finally có luôn chạy không?"
level: junior
access: pro
order: 410
subtopic: classes-enums-records
tags: [final, exceptions]
posts: [exception-trong-java, bat-bien-equals-hashcode-va-final]
related: [java-checked-vs-unchecked-exceptions, try-with-resources-suppressed-exceptions, java-immutable-class-design]
quiz:
  question: "`int f() { try { return 1; } finally { return 2; } }` trả về gì?"
  options:
    - "`2`: `return` trong `finally` ghi đè giá trị của `try`"
    - "`1`, vì `try` đã `return` trước"
    - "Lỗi biên dịch: không được `return` trong `finally`"
    - "`1`, và `finally` bị bỏ qua vì đã `return`"
  answer: 0
  why: "`finally` vẫn chạy khi `try` có `return`, và `return` trong `finally` thay giá trị trả về (còn nuốt cả exception). Vì vậy đừng `return`/`throw` trong `finally`."
  wrong:
    - "Giá trị `1` đã được tính, nhưng `finally` chạy trước khi method thoát và `return 2` thay nó."
    - "Java cho phép `return` trong `finally`; cùng lắm `javac -Xlint` cảnh báo."
    - "`return` trong `try` không bỏ qua được `finally`; `finally` vẫn chạy trước khi method trả về."
---

## Trả lời ngắn

Ba thứ chỉ giống tên: **`final`** khoá không cho đổi, **`finally`** là khối dọn dẹp luôn chạy sau `try`, **`finalize()`** là method cũ đã **deprecated, sắp bị xoá**.

| | Là gì | Phải nhớ |
|---|---|---|
| `final` | từ khoá | chỉ khoá tham chiếu, không làm object immutable |
| `finally` | khối đi sau `try` | luôn chạy, trừ `System.exit`, JVM bị kill, thread treo |
| `finalize()` | method GC gọi | đã deprecated; dùng try-with-resources, `Cleaner` |

**3 ý phải nói:**

1. `final List` vẫn thêm phần tử được.
2. `finally` chạy cả khi `try` có `return`.
3. Đừng `return` trong `finally`: nó nuốt lỗi gốc.

## 1. `final` khoá cái gì?

`final` khoá **cái nhãn**, không khoá **đồ trong hộp**: không dán nhãn sang hộp khác được, nhưng vẫn bỏ đồ vào hộp được.

```java
final List<String> items = new ArrayList<>();
items.add("a");              // OK
items = new ArrayList<>();   // lỗi biên dịch
```

Đặt ở method thì lớp con không override được; đặt ở class thì không kế thừa được (như `String`).

## 2. `finally` có luôn chạy không?

Chạy sau `try` và `catch`, kể cả khi có `return`. Chỉ không chạy khi gọi `System.exit()` hoặc JVM bị tắt đột ngột.

```java
int f() {
    try { return 1; }
    finally { return 2; }  // trả 2, và nuốt luôn exception nếu có
}
```

## 3. Dùng gì thay `finalize`?

- **try-with-resources**: tự đóng tài nguyên đúng lúc.
- `finalize` bị đánh dấu sẽ xoá (Java 18, JEP 421) vì không biết lúc nào chạy và làm chậm GC.

## Câu hỏi nối tiếp

- **`static final` khác `final` thế nào?** Là hằng số của cả class, dùng chung một giá trị.
- **Muốn list không sửa được thì làm sao?** Dùng `List.copyOf(...)`.
- **Bẫy:** "`final List` là list immutable." Chỉ biến bị khoá, nội dung vẫn đổi được.
