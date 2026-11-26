---
title: "How do you use Optional properly? How does orElse differ from orElseGet?"
level: mid
access: free
order: 1070
tags: [optional, api-design]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-pipeline-lazy-map-flatmap]
---

## Short answer

`Optional` was designed as a return type for methods that may have "no result", forcing callers to handle the empty case explicitly instead of forgetting a `null` check. `orElse(x)` always evaluates `x`, even when a value is present, while `orElseGet(supplier)` only calls the supplier when empty, so use `orElseGet` when the default is expensive (a DB query, a large object). Don't use `Optional` for fields, method parameters or collection elements.

## Deep dive

```java
Optional<User> findByEmail(String email);          // the right place: a return type

String city = repo.findByEmail(email)
    .map(User::address)
    .map(Address::city)
    .orElse("UNKNOWN");                            // constant: orElse is fine

User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id)); // the most common use in services

User def = cache.find(key).orElseGet(() -> loadFromDb(key)); // lazy
// .orElse(loadFromDb(key)) would hit the DB even on a cache hit
```

### Why not fields or parameters
- `Optional` is not `Serializable`, which hurts with JPA, older Jackson, sessions.
- It adds an object per field; an `Optional` parameter can still be passed `null`, so nothing is solved. Use overloads or a documented nullable parameter.
- An empty collection beats `Optional<List<T>>`.

### Anti-patterns
- `opt.isPresent() ? opt.get() : null`: just a longer `null` check; use `map/orElse/ifPresent`.
- Unchecked `opt.get()`: since Java 10 prefer `orElseThrow()` to make the intent explicit.
- Returning `null` from a method typed `Optional`.
- `Optional<Integer>` instead of `OptionalInt` on hot paths.

## Tips & follow-ups

- Follow-up: `map` vs `flatMap` on Optional → `flatMap` when the function itself returns an `Optional`.
- Java 9+: `ifPresentOrElse`, `or()`, and `stream()` to plug into a stream pipeline.
- Spring Data returns `Optional` from `findById`; `getReferenceById` doesn't, because it returns a lazy proxy.
- **Common misconception:** `Optional` eliminates `NullPointerException`. It only clarifies the contract of a return type; everything else can still be `null`.
