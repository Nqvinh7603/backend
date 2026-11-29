---
title: "Type erasure là gì và gây ra những hạn chế nào?"
level: mid
access: free
order: 630
subtopic: generics
tags: [generics, type-erasure]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-reflection-uses-and-costs]
---

## Trả lời ngắn

**Type erasure** (xoá kiểu) là cách Java cài generics: compiler **kiểm tra kiểu rồi xoá type argument**, thay `T` bằng bound của nó (thường là `Object`) và chèn cast ở chỗ dùng. Lúc chạy, `List<String>` và `List<Integer>` **là cùng một class**. Hệ quả: không có `List<int>`, không `new T()`, không `new T[]`, không `instanceof List<String>` trên `Object`.

## 1. Vì sao Java chọn erasure?

Để **tương thích ngược** với bytecode và thư viện viết trước Java 5 (migration compatibility). Code cũ dùng `List` thô vẫn chạy cùng code mới.

## 2. Erasure gây những hạn chế nào?

| Hạn chế | Lý do | Cách vượt qua |
|---|---|---|
| `List<int>` | `T` thành `Object`, primitive không phải `Object` | `Integer` (autoboxing), `IntStream`, `int[]` |
| `new T()` | runtime không biết `T` | truyền `Supplier<T>` hoặc `Class<T>` |
| `new T[n]` | mảng cần kiểu cụ thể lúc chạy | `(T[]) Array.newInstance(clazz, n)` hoặc `List<T>` |
| `obj instanceof List<String>` (obj là `Object`) | không còn thông tin | `instanceof List<?>` |
| `catch (MyEx<T> e)` | không cho generic exception | không có |
| Overload chỉ khác type argument | sau erasure trùng chữ ký | đổi tên method |

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); }   // thay cho new T()
}
```

## 3. Bridge method là gì?

`class Node implements Comparable<Node>` có `compareTo(Node)`. Sau erasure, interface chỉ còn `compareTo(Object)`. Compiler sinh thêm **method synthetic** `compareTo(Object)` gọi sang `compareTo((Node) o)` để giữ đa hình. Nó lộ ra trong stack trace và reflection (`Method.isBridge()`).

## 4. Raw type và heap pollution nguy hiểm ra sao?

- **Raw type** (`List` không tham số): tắt kiểm tra kiểu, chỉ còn cảnh báo unchecked.
- **Heap pollution** (ô nhiễm heap): biến `List<String>` thực ra chứa `Integer`; `ClassCastException` nổ ở chỗ đọc, xa chỗ gây lỗi.
- Chỉ dùng raw type ở **class literal** (`List.class`) và `instanceof`.

## Tóm tắt

- Erasure: kiểm tra lúc biên dịch, xoá lúc chạy.
- Lý do: tương thích ngược trước Java 5.
- Không `List<int>`, `new T()`, `new T[]`, `instanceof List<String>`.
- Truyền `Supplier<T>`/`Class<T>` khi cần kiểu lúc chạy.

## Câu hỏi nối tiếp

- **Vậy Jackson/Spring biết kiểu generic bằng cách nào?** Signature của field, method, superclass vẫn nằm trong class file (`getGenericType()`).
- **So với C# thì sao?** C# có reified generics (giữ kiểu lúc chạy); Project Valhalla đang hướng tới generics trên primitive.
- **Bẫy:** "Mọi thông tin generic đều mất." Chỉ kiểu của object lúc chạy mất; khai báo trong class file thì còn.

::::deep[instanceof với generic từ Java 16, varargs và @SafeVarargs]
- Từ Java 16, `x instanceof List<String> l` được phép khi kiểu tĩnh của `x` đã là `Collection<String>` hay `List<String>` (phép kiểm tra không cần thông tin đã bị xoá).
- Varargs generic (`T...`) tạo mảng `Object[]` nên cũng có nguy cơ heap pollution.
- `@SafeVarargs` chỉ đánh dấu khi method không ghi vào và không để lộ mảng varargs; chỉ đặt được trên constructor và method `static`, `final` hoặc `private` (`private` từ Java 9).
::::

::::deep[Super type token: Jackson đọc `List<User>` bằng cách nào]
| Thông tin | Còn lúc runtime? |
|---|---|
| Kiểu của object `new ArrayList<User>()` | Không, chỉ là `ArrayList` |
| Kiểu field `List<User> users` | Có (attribute `Signature`) |
| Kiểu tham số/kết quả của method | Có |
| Kiểu superclass `extends TypeRef<List<User>>` | Có |

```java
List<User> users = mapper.readValue(json, new TypeReference<List<User>>() {});
List raw = mapper.readValue(json, List.class);   // List<LinkedHashMap>; cast sang User → ClassCastException
```

Cặp `{}` tạo một **subclass ẩn danh**; superclass của nó ghi đúng `List<User>` và đọc được qua `getClass().getGenericSuperclass()`. Cùng ý tưởng: `ParameterizedTypeReference` của Spring (`RestTemplate.exchange`), `TypeToken` của Gson, `TypeLiteral` của Guice; Spring MVC đọc `@RequestBody List<User>` qua `Method.getGenericParameterTypes()`, Spring Data suy ra entity từ `JpaRepository<User, Long>`.

Bẫy: helper generic `<T> List<T> parse(String json)` tạo `new TypeReference<List<T>>() {}` bên trong thì token chỉ chứa `T`, Jackson lại trả map. Nhận `Class<T>` từ người gọi và dựng `mapper.getTypeFactory().constructCollectionType(List.class, clazz)`.
::::
