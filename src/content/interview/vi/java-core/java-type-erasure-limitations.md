---
title: "Type erasure là gì và gây ra những hạn chế nào?"
level: mid
access: pro
order: 630
subtopic: generics
tier: extended
tags: [generics, type-erasure]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-reflection-uses-and-costs]
quiz:
  question: "Trong `class Box<T>`, viết `T item = new T();` thì sao, và thay bằng gì?"
  options:
    - "Chạy được vì JVM biết `T` lúc runtime"
    - "Chạy được nếu mọi `T` dùng tới có constructor không tham số"
    - "Biên dịch được nhưng ném `ClassCastException` lúc chạy"
    - "Lỗi biên dịch vì `T` bị xoá; truyền `Supplier<T>` vào"
  answer: 3
  why: "Type erasure xoá type argument sau khi kiểm tra kiểu, nên lúc chạy không biết `T` là gì để `new`. Cần kiểu lúc chạy thì truyền `Supplier<T>` hoặc `Class<T>` vào."
  wrong:
    - "Sau khi biên dịch `T` bị xoá, JVM không còn biết `T` là class nào để tạo object."
    - "Compiler từ chối `new T()` ngay cả khi mọi kiểu dùng làm `T` đều có constructor không tham số."
    - "Code không qua được bước biên dịch, nên không có lúc chạy nào để ném `ClassCastException`."
---

## Trả lời ngắn

**Type erasure**: compiler **kiểm tra kiểu generic rồi xoá đi**. Lúc chạy, `List<String>` và `List<Integer>` **là cùng một class**.

```mermaid
flowchart TD
  S["Source: List of String"] -->|"javac kiểm tra kiểu"| X["Xoá type argument<br/>T thành Object"]
  X --> B["Bytecode: List thô<br/>+ cast chèn sẵn"]
  B --> R["Runtime: một class List<br/>cho mọi T"]
  R --> L["Không new T()<br/>không new T[n]"]
```

**3 ý phải nói:**

1. Xoá để code cũ trước Java 5 vẫn chạy chung được.
2. Vì vậy không viết được `new T()` hay `new T[n]`.
3. Cần kiểu lúc chạy thì truyền `Class<T>` hoặc `Supplier<T>`.

## 1. Erasure gây những hạn chế nào?

Giống nhãn hộp chỉ dán lúc đóng gói ở kho, tới tay người dùng thì nhãn đã bị bóc.

| Không làm được | Cách thay |
|---|---|
| `List<int>` | `List<Integer>` hoặc `int[]` |
| `new T()` | truyền `Supplier<T>` |
| `obj instanceof List<String>` | `obj instanceof List<?>` |

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); } // thay cho new T()
}
```

## 2. Raw type nguy hiểm thế nào?

`List` không ghi kiểu tắt hết kiểm tra. Một `List<String>` có thể bị lẻn vào `Integer`, rồi lỗi `ClassCastException` nổ ở chỗ đọc, xa chỗ gây lỗi.

## 3. Vậy Jackson biết `List<User>` bằng cách nào?

Kiểu khai báo của field, method, class cha vẫn còn trong file class. Jackson dùng mẹo class cha:

```java
mapper.readValue(json, new TypeReference<List<User>>() {});
```

## Câu hỏi nối tiếp

- **C# có giống vậy không?** Không, C# giữ kiểu generic lúc chạy.
- **Cặp `{}` trong `TypeReference` để làm gì?** Tạo class con ẩn danh, ghi lại `List<User>` vào class cha.
- **Bẫy:** "Mọi thông tin generic đều mất." Chỉ kiểu của object lúc chạy mất; khai báo trong file class vẫn còn.
