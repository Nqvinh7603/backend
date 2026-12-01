---
title: "How do you use Optional properly? How does orElse differ from orElseGet?"
level: mid
access: free
order: 740
subtopic: lambda-streams
tags: [optional, api-design]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-pipeline-lazy-map-flatmap]
---

## Short answer

`Optional` is a **return type** for methods that may have "no result", forcing the caller to handle the empty case. **`orElse(x)` always evaluates `x`**; **`orElseGet(supplier)` calls it only when empty**. Don't use `Optional` as a **field, parameter or collection element**.

```mermaid
flowchart TD
  A["repo.findById(id)"] --> B["Optional has a value?"]
  B -->|"yes"| C["map, take the value"]
  B -->|"empty, cheap default"| D["orElse(constant)"]
  B -->|"empty, costly default"| E["orElseGet(supplier)"]
  B -->|"empty is an error"| F["orElseThrow"]
```

**3 points to say:**

1. `Optional` is for **return types**; **not** for fields, parameters or collection elements (return an empty collection, not `Optional<List>`).
2. **`orElse(x)` always evaluates `x`**, even when a value is present; **`orElseGet`** is lazy, use it for DB queries or big objects.
3. Services mostly use **`orElseThrow`**; avoid `isPresent()` + `get()`, use **`map`/`orElse`/`ifPresent`**.

## 1. How do you use `Optional` in the right place?

```java
Optional<User> findByEmail(String email);          // right place: return type

String city = repo.findByEmail(email)
    .map(User::address)
    .map(Address::city)
    .orElse("UNKNOWN");                            // a constant: orElse is fine

User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id)); // the most common in services
```

## 2. How does `orElse` differ from `orElseGet`?

```java
cache.find(key).orElseGet(() -> loadFromDb(key));  // queries only on a cache miss
cache.find(key).orElse(loadFromDb(key));           // queries the DB even on a cache hit
```

| Criterion | `orElse(x)` | `orElseGet(() -> x)` |
|---|---|---|
| When `x` is computed | always | only when empty |
| Good for | constants, values already at hand | DB queries, large objects |

## 3. Why not use it for fields or parameters?

- **Not `Serializable`**: trouble with JPA, older Jackson, sessions.
- **One extra object** per field.
- **An `Optional` parameter can still be `null`**: nothing solved. Use overloads or a documented nullable parameter.
- **Collections**: return an empty collection, not `Optional<List<T>>`.

## 4. Which anti-patterns are common?

- `opt.isPresent() ? opt.get() : null`: just a longer `null` check; use `map/orElse/ifPresent`.
- Unchecked `opt.get()`: since Java 10 use `orElseThrow()` to make intent clear.
- Returning `null` from a method typed `Optional`.
- `Optional<Integer>` on a hot path: use `OptionalInt`.

## Follow-up questions

- **`map` vs `flatMap` on Optional?** `flatMap` when the function returns an `Optional`, avoiding `Optional<Optional<T>>`.
- **What did Java 9+ add?** `ifPresentOrElse`, `or()`, `stream()` to plug into a stream pipeline.
- **What about Spring Data?** `findById` returns `Optional`; `getReferenceById` doesn't, because it returns a lazy proxy.
- **Trap:** "`Optional` eliminates `NullPointerException`." It only clarifies the contract of the return type; everything else can still be `null`.
