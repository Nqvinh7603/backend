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

Type erasure nghĩa là compiler kiểm tra kiểu generic xong thì xoá đi. Lúc chạy, object `ArrayList<String>` và `ArrayList<Integer>` là cùng một class.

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

## 1. `T` bị xoá nên `new T()` không biên dịch được

Sau khi `javac` chạy xong, `T` trong `Repo<T>` chỉ còn là `Object`; nếu khai báo `T extends Number` thì còn `Number`. JVM không biết phải tạo object của class nào, nên bên gọi phải đưa cách tạo vào:

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); } // thay cho new T()
}
```

Gọi `new Repo<>(User::new)` là xong. Vài giới hạn khác cùng nguyên nhân (`obj` ở đây có kiểu `Object`):

| Không làm được | Cách thay |
|---|---|
| `List<int>` | `List<Integer>` hoặc `int[]` |
| `new T()` | truyền `Supplier<T>` |
| `obj instanceof List<String>` | `obj instanceof List<?>` |

## 2. Raw type để lọt `Integer` vào `List<String>`

Một method cũ nhận tham số `List` không ghi kiểu rồi `add(42)`. Compiler chỉ cảnh báo, và lúc chạy cũng không ai chặn vì list không biết mình chứa `String`. Tới khi code khác viết `String s = list.get(0)`, phép ép mà compiler chèn sẵn mới ném `ClassCastException`, cách xa chỗ gây lỗi. Bật `-Xlint:unchecked` để thấy các chỗ này khi build.

## 3. Jackson đọc `List<User>` từ class cha của `TypeReference`

Object lúc chạy mất kiểu, nhưng khai báo của field, method và class cha vẫn được ghi trong file class. Jackson lấy kiểu từ đó:

```java
mapper.readValue(json, new TypeReference<List<User>>() {});
```

Cặp `{}` tạo một class con không tên, có class cha được ghi lại là `TypeReference<List<User>>`.

## Câu hỏi nối tiếp

- **C# có giống vậy không?** Không, C# giữ kiểu generic lúc chạy.
- **Truyền `List.class` cho Jackson thì sao?** Mỗi phần tử thành `LinkedHashMap`, tới lúc dùng như `User` mới ném `ClassCastException`.
- **Bẫy:** Nói mọi thông tin generic đều mất thì không giải thích được Jackson hay Spring. Chỉ object mất kiểu, khai báo trong file class vẫn còn.
