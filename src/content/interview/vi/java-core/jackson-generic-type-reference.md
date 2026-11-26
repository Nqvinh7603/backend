---
title: "Generics đã bị erase, vậy Jackson làm sao biết phải deserialize thành List<User>?"
level: senior
access: pro
order: 1130
tags: [generics, type-erasure, jackson, reflection]
posts: [generics-type-erasure]
related: [java-type-erasure-limitations, java-reflection-uses-and-costs]
---

## Trả lời ngắn

Erasure chỉ xoá kiểu của object lúc runtime, còn chữ ký generic trong khai báo (field, tham số method, superclass) vẫn nằm trong attribute `Signature` của class file và đọc được qua reflection. Jackson dùng kỹ thuật super type token: `new TypeReference<List<User>>() {}` tạo một anonymous subclass, và `getGenericSuperclass()` của subclass đó trả về `ParameterizedType` chứa đúng `List<User>`.

## Giải thích sâu

```java
List<User> users = mapper.readValue(json, new TypeReference<List<User>>() {});

// Cơ chế bên trong
abstract class TypeRef<T> {
    final Type type;
    protected TypeRef() {
        type = ((ParameterizedType) getClass().getGenericSuperclass())
                .getActualTypeArguments()[0];       // List<User>
    }
}
```

`mapper.readValue(json, List.class)` chỉ cho `List<LinkedHashMap>`, vì `List.class` không mang type argument; lỗi chỉ lộ ra khi cast phần tử sang `User`.

### Spring cũng làm vậy
- `RestTemplate.exchange(..., new ParameterizedTypeReference<List<User>>() {})`.
- Spring MVC đọc kiểu tham số `@RequestBody List<User>` qua `Method.getGenericParameterTypes()` → `ResolvableType`.
- Spring Data suy ra entity type của `UserRepository extends JpaRepository<User, Long>` từ generic interface.
- Gson có `TypeToken`, Guice có `TypeLiteral`: cùng một ý tưởng.

### Điều kiện để hoạt động
Kiểu phải được "chốt" ở chỗ khai báo. Nếu viết `<T> List<T> parse(String json) { return mapper.readValue(json, new TypeReference<List<T>>() {}); }` thì token chỉ chứa biến kiểu `T`, Jackson không biết `T` là gì và lại trả về map. Phải truyền `JavaType`/`Class<T>` từ người gọi: `mapper.getTypeFactory().constructCollectionType(List.class, clazz)`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: phân biệt "type của object lúc runtime" (mất) với "type trong khai báo" (còn).
- Nối tiếp: "Vì sao `TypeReference` phải là abstract hoặc có `{}`?" → để buộc tạo subclass, nơi type argument được ghi vào class file.
- Trong generic helper, nhận `JavaType` hoặc `TypeReference<T>` làm tham số thay vì tự tạo bên trong.
- **Hiểu lầm thường gặp:** Jackson "đoán" kiểu từ JSON. JSON không có thông tin kiểu; không có token thì object lồng nhau thành `LinkedHashMap`.
