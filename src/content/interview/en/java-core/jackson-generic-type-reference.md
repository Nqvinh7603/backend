---
title: "Generics are erased, so how does Jackson know to deserialize into a List<User>?"
level: senior
access: pro
order: 1130
tags: [generics, type-erasure, jackson, reflection]
posts: [generics-type-erasure]
related: [java-type-erasure-limitations, java-reflection-uses-and-costs]
---

## Short answer

Erasure only removes the runtime type of objects; generic signatures in declarations (fields, method parameters, superclasses) stay in the class file's `Signature` attribute and are readable via reflection. Jackson uses the super type token trick: `new TypeReference<List<User>>() {}` creates an anonymous subclass, and that subclass's `getGenericSuperclass()` returns a `ParameterizedType` holding exactly `List<User>`.

## Deep dive

```java
List<User> users = mapper.readValue(json, new TypeReference<List<User>>() {});

// What happens inside
abstract class TypeRef<T> {
    final Type type;
    protected TypeRef() {
        type = ((ParameterizedType) getClass().getGenericSuperclass())
                .getActualTypeArguments()[0];       // List<User>
    }
}
```

`mapper.readValue(json, List.class)` only yields a `List<LinkedHashMap>`, because `List.class` carries no type argument; the bug only appears when you cast an element to `User`.

### Spring does the same
- `RestTemplate.exchange(..., new ParameterizedTypeReference<List<User>>() {})`.
- Spring MVC reads the type of `@RequestBody List<User>` via `Method.getGenericParameterTypes()` → `ResolvableType`.
- Spring Data infers the entity type of `UserRepository extends JpaRepository<User, Long>` from the generic interface.
- Gson's `TypeToken` and Guice's `TypeLiteral`: same idea.

### When it works
The type must be fixed at the declaration site. If you write `<T> List<T> parse(String json) { return mapper.readValue(json, new TypeReference<List<T>>() {}); }`, the token only contains the type variable `T`; Jackson doesn't know what `T` is and you get maps again. Pass a `JavaType`/`Class<T>` from the caller instead: `mapper.getTypeFactory().constructCollectionType(List.class, clazz)`.

## Tips & follow-ups

- Bonus points: separate "runtime type of an object" (lost) from "type in a declaration" (kept).
- Follow-up: "Why must `TypeReference` be abstract or use `{}`?" → to force a subclass, where the type argument is written to the class file.
- In generic helpers, take a `JavaType` or `TypeReference<T>` parameter rather than building one inside.
- **Common misconception:** Jackson "guesses" the type from the JSON. JSON has no type information; without a token, nested objects become `LinkedHashMap`.
