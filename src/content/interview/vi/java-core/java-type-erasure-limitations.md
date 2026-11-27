---
title: "Type erasure là gì và gây ra những hạn chế nào?"
level: mid
access: free
order: 1060
tags: [generics, type-erasure]
posts: [generics-trong-java]
related: [jackson-generic-type-reference, generics-wildcards-pecs]
---

## Trả lời ngắn

Type erasure là cách Java cài generics: compiler kiểm tra kiểu rồi xoá type argument, thay `T` bằng bound của nó (thường là `Object`) và chèn cast ở chỗ dùng. Lúc runtime `List<String>` và `List<Integer>` là cùng một class `List`. Hệ quả: không có `List<int>`, không `new T()`, không `new T[]`, không `obj instanceof List<String>` khi `obj` là `Object`, và không overload được hai method chỉ khác type argument.

## Giải thích sâu

Erasure được chọn để tương thích ngược với bytecode và thư viện trước Java 5 (migration compatibility).

| Hạn chế | Lý do | Cách vượt qua |
|---|---|---|
| `List<int>` | `T` bị xoá thành `Object`, primitive không phải `Object` | dùng `Integer` (autoboxing) hoặc `IntStream`, `int[]` |
| `new T()` | runtime không biết `T` | truyền `Supplier<T>` hoặc `Class<T>` |
| `new T[n]` | mảng cần kiểu cụ thể lúc runtime | `(T[]) Array.newInstance(clazz, n)` hoặc dùng `List<T>` |
| `obj instanceof List<String>` (với `obj` là `Object`) | không có thông tin | `instanceof List<?>`; từ Java 16 chỉ được khi kiểu tĩnh đã là `Collection<String>` hay `List<String>` |
| `catch (MyEx<T> e)` | không cho generic exception | — |

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); }       // thay cho new T()
}
```

### Bridge method
Khi `class Node implements Comparable<Node>` có `compareTo(Node)`, sau erasure interface chỉ còn `compareTo(Object)`. Compiler sinh thêm một method synthetic `compareTo(Object)` gọi sang `compareTo((Node) o)` để giữ đa hình. Bridge method lộ ra trong stack trace và trong reflection (`Method.isBridge()`).

### Raw type và heap pollution
Raw type (`List` không tham số) tắt kiểm tra kiểu, chỉ còn cảnh báo unchecked. Trộn raw type với generic dễ gây heap pollution: một biến `List<String>` thực ra chứa `Integer`, và `ClassCastException` xảy ra ở chỗ đọc, xa chỗ gây lỗi. Chỉ dùng raw type ở class literal (`List.class`) và `instanceof`. Varargs generic (`T...`) tạo mảng `Object[]` nên cũng có nguy cơ này; `@SafeVarargs` chỉ đánh dấu khi method không ghi vào và không để lộ mảng varargs.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Vậy Jackson/Spring biết kiểu generic bằng cách nào?" → signature của field, method, superclass vẫn được giữ trong class file (`getGenericType()`).
- Ghi điểm: so sánh với C# (reified generics) và nhắc Project Valhalla đang hướng tới generics trên primitive.
- `@SafeVarargs` chỉ đặt được trên constructor và method `static`, `final` hoặc `private` (`private` từ Java 9).
- **Hiểu lầm thường gặp:** "mọi thông tin generic đều mất". Chỉ kiểu của object lúc runtime bị mất; khai báo trong class file thì còn.
