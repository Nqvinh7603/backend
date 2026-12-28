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

`Optional` is a return type for methods that may find nothing. `orElse(x)` always evaluates `x`; `orElseGet` does so only when it is empty.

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

## 1. `orElse` always evaluates its argument, `orElseGet` doesn't

Turn on SQL logging and you'll see it: the cache returned a value and the DB was queried anyway. The first line is to blame.

```java
cache.find(key).orElse(loadFromDb(key));         // queries the DB even on a cache hit
cache.find(key).orElseGet(() -> loadFromDb(key)); // queries only when empty
```

Java evaluates arguments before it calls a method, so `loadFromDb(key)` runs before `orElse` can look at whether there is a value. `orElseGet` takes a lambda and calls it only when empty. When the default is a constant like `"UNKNOWN"`, plain `orElse` is shorter and fine.

## 2. Use `Optional` as a return type

The return type of `findByEmail` warns the caller that there may be nobody. The caller has to choose between throwing and falling back to a default.

```java
Optional<User> findByEmail(String email);        // right place: return type
User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id));
String city = repo.findByEmail(email).map(User::city).orElse("UNKNOWN");
```

Keep fields and parameters as ordinary types. `Optional` is not `Serializable`, and as a parameter it makes callers wrap their value while still letting them pass `null`.

## 3. `Optional` misuses to fix in code review

- `opt.isPresent() ? opt.get() : null` is a `null` check written the long way; chain `map` and `orElse`.
- A method typed `Optional` that does `return null`: the caller's `.map(...)` throws `NullPointerException`. Return `Optional.empty()`.
- `Optional<List<T>>` forces two checks; an empty list is enough.

## Follow-up questions

- **How do `map` and `flatMap` differ?** When the inner function also returns `Optional`, use `flatMap` to avoid `Optional<Optional<T>>`.
- **Where does Spring Data use it?** `findById` returns `Optional`.
- **Trap:** Calling `opt.get()` without a check throws `NoSuchElementException` on an empty `Optional`. Only the exception name changes; the request still fails.
