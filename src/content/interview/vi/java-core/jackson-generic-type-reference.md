---
title: "Generics đã bị erase, vậy Jackson làm sao biết phải deserialize thành List<User>?"
level: senior
access: pro
order: 1130
tags: [generics, type-erasure, jackson, reflection]
posts: [generics-trong-java]
related: [java-type-erasure-limitations, java-reflection-uses-and-costs]
---

## Trả lời ngắn

Erasure chỉ xoá **kiểu của object lúc runtime**. **Kiểu trong khai báo** (field, tham số method, superclass) vẫn nằm trong class file và đọc được bằng reflection. Jackson dùng **super type token**: `new TypeReference<List<User>>() {}` tạo một subclass ẩn danh, và superclass của nó ghi đúng `List<User>`.

## 1. Erasure xoá gì, giữ gì?

| Thông tin | Còn lúc runtime? |
|---|---|
| Kiểu của một object `new ArrayList<User>()` | Không, chỉ là `ArrayList` |
| Kiểu field `List<User> users` | Có (attribute `Signature`) |
| Kiểu tham số/kết quả của method | Có |
| Kiểu superclass `extends TypeRef<List<User>>` | Có |

## 2. `TypeReference` hoạt động thế nào?

```java
List<User> users = mapper.readValue(json, new TypeReference<List<User>>() {});

abstract class TypeRef<T> {
    final Type type;
    protected TypeRef() {
        type = ((ParameterizedType) getClass().getGenericSuperclass())
                .getActualTypeArguments()[0];   // List<User>
    }
}
```

Cặp `{}` buộc tạo **subclass**, nơi type argument được ghi vào class file.

## 3. Không dùng token thì sao?

```java
List users = mapper.readValue(json, List.class);  // List<LinkedHashMap>
User u = (User) users.get(0);                     // ClassCastException
```

`List.class` không mang type argument, nên phần tử thành `LinkedHashMap`. Lỗi chỉ lộ ra khi cast.

## 4. Spring và thư viện khác cũng làm vậy?

- **`RestTemplate.exchange(..., new ParameterizedTypeReference<List<User>>() {})`**.
- **Spring MVC**: đọc `@RequestBody List<User>` qua `Method.getGenericParameterTypes()` → `ResolvableType`.
- **Spring Data**: suy ra entity của `UserRepository extends JpaRepository<User, Long>` từ generic interface.
- **Gson** có `TypeToken`, **Guice** có `TypeLiteral`: cùng một ý tưởng.

## Tóm tắt

- Mất: kiểu của object. Còn: kiểu trong khai báo.
- `TypeReference` = subclass ẩn danh, đọc `getGenericSuperclass()`.
- `readValue(json, List.class)` cho `List<LinkedHashMap>`.
- Kiểu phải được "chốt" ở chỗ khai báo; biến kiểu `T` thì không đủ.

## Câu hỏi nối tiếp

- **Viết generic helper `<T> List<T> parse(String json)` được không?** Nếu tạo `new TypeReference<List<T>>() {}` bên trong thì token chỉ chứa `T`, Jackson lại trả map. Nhận `JavaType`/`Class<T>` từ người gọi: `mapper.getTypeFactory().constructCollectionType(List.class, clazz)`.
- **Vì sao `TypeReference` phải abstract hoặc có `{}`?** Để buộc tạo subclass, nơi type argument được ghi lại.
- **Bẫy:** "Jackson đoán kiểu từ JSON." JSON không có thông tin kiểu; không có token thì object lồng nhau thành `LinkedHashMap`.
