---
title: "Generics are erased, so how does Jackson know to deserialize into a List<User>?"
level: senior
access: pro
order: 1130
tags: [generics, type-erasure, jackson, reflection]
posts: [generics-trong-java]
related: [java-type-erasure-limitations, java-reflection-uses-and-costs]
---

## Short answer

Erasure only removes **an object's runtime type**. **Declared types** (fields, method parameters, superclass) stay in the class file and are readable through reflection. Jackson uses a **super type token**: `new TypeReference<List<User>>() {}` creates an anonymous subclass whose superclass records exactly `List<User>`.

## 1. What does erasure remove, what does it keep?

| Information | Available at runtime? |
|---|---|
| Type of an object `new ArrayList<User>()` | No, just `ArrayList` |
| Field type `List<User> users` | Yes (`Signature` attribute) |
| Method parameter/return types | Yes |
| Superclass type `extends TypeRef<List<User>>` | Yes |

## 2. How does `TypeReference` work?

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

The `{}` forces a **subclass**, where the type argument is written into the class file.

## 3. What happens without a token?

```java
List users = mapper.readValue(json, List.class);  // List<LinkedHashMap>
User u = (User) users.get(0);                     // ClassCastException
```

`List.class` carries no type argument, so elements become `LinkedHashMap`. The error only shows at the cast.

## 4. Do Spring and other libraries do the same?

- **`RestTemplate.exchange(..., new ParameterizedTypeReference<List<User>>() {})`**.
- **Spring MVC**: reads `@RequestBody List<User>` via `Method.getGenericParameterTypes()` → `ResolvableType`.
- **Spring Data**: infers the entity of `UserRepository extends JpaRepository<User, Long>` from the generic interface.
- **Gson** has `TypeToken`, **Guice** has `TypeLiteral`: the same idea.

## Summary

- Lost: the object's type. Kept: declared types.
- `TypeReference` = an anonymous subclass, read via `getGenericSuperclass()`.
- `readValue(json, List.class)` gives `List<LinkedHashMap>`.
- The type must be fixed at the declaration site; a type variable `T` is not enough.

## Follow-up questions

- **Can you write a generic helper `<T> List<T> parse(String json)`?** If it builds `new TypeReference<List<T>>() {}` inside, the token only holds `T` and Jackson returns maps again. Take a `JavaType`/`Class<T>` from the caller: `mapper.getTypeFactory().constructCollectionType(List.class, clazz)`.
- **Why must `TypeReference` be abstract or use `{}`?** To force a subclass, where the type argument is recorded.
- **Trap:** "Jackson guesses the type from the JSON." JSON has no type info; without a token nested objects become `LinkedHashMap`.
