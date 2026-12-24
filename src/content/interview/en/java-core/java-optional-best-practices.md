---
title: "How do you use Optional properly? How does orElse differ from orElseGet?"
level: mid
access: pro
order: 740
subtopic: lambda-streams
tags: [optional, api-design]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-pipeline-lazy-map-flatmap]
quiz:
  question: "`cache.find(id).orElse(loadFromDb(id))` when the cache **has** a value: does `loadFromDb` run?"
  options:
    - "No: `orElse` only evaluates when the `Optional` is empty"
    - "No: the JIT sees the result is unused and drops the call"
    - "Yes, but only on the first call; `Optional` caches it after that"
    - "Yes: `orElse(x)` always evaluates `x`, even when a value exists"
  answer: 3
  why: "The argument of `orElse` is evaluated before the call, so the DB query runs even when a value exists. `orElseGet(() -> loadFromDb(id))` only calls the supplier when empty."
  wrong:
    - "That is how `orElseGet` behaves. With `orElse`, Java evaluates the argument before making the call."
    - "The call may have side effects (a DB query), so the JIT is not allowed to drop it."
    - "`Optional` caches nothing; `loadFromDb` is called every time this line runs."
---

## Short answer

`Optional` is a **return type** for methods that may "have no result", forcing callers to handle the empty case. **`orElse(x)` always evaluates `x`**, **`orElseGet` only when empty**.

```mermaid
flowchart TD
  A["repo.findById(id)"] --> B["Optional has a value?"]
  B -->|"yes"| C["map, take the value"]
  B -->|"empty, cheap default"| D["orElse(constant)"]
  B -->|"empty, costly default"| E["orElseGet(supplier)"]
  B -->|"empty is an error"| F["orElseThrow"]
```

**3 points to say:**

1. Use it only as a return type, not as a field or parameter.
2. For an expensive default (a DB query), use `orElseGet`.
3. Services usually use `orElseThrow`.

## 1. Where does `Optional` belong?

Like a gift box that may be empty: you check inside before using it.

```java
Optional<User> findByEmail(String email);        // right place: return type
User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id));
String city = repo.findByEmail(email).map(User::city).orElse("UNKNOWN");
```

## 2. How do `orElse` and `orElseGet` differ?

```java
cache.find(key).orElse(loadFromDb(key));         // queries the DB even on a cache hit
cache.find(key).orElseGet(() -> loadFromDb(key)); // queries only when empty
```

The argument of `orElse` is evaluated before the call, so it always runs.

## 3. Which anti-patterns are common?

- `opt.isPresent() ? opt.get() : null`: just a longer `null` check; use `map`, `orElse`.
- Returning `null` from a method typed `Optional`.
- Returning `Optional<List<T>>`: return an empty list.

## Follow-up questions

- **How do `map` and `flatMap` differ?** Use `flatMap` when the inner function also returns `Optional`, to avoid `Optional<Optional<T>>`.
- **Where does Spring Data use it?** `findById` returns `Optional`.
- **Trap:** "`Optional` kills every `NullPointerException`." It only clarifies return types; other places can still be `null`.
