---
title: "How do you write an immutable class? Is a record fully immutable?"
level: mid
access: free
order: 450
subtopic: classes-enums-records
tags: [immutability, record, design]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, equals-hashcode-contract, java-string-immutability-string-pool]
---

## Short answer

An immutable class needs: **`private final` fields, no setters, a `final` class**, **defensive copies** of mutable fields on the way in and out, and "modifying" methods that return **a new object**. In return you get free thread safety, safe `HashMap` keys and easy caching. **Records are only shallowly immutable**: a mutable `List` component can still be changed from outside.

## 1. What are the five rules?

- **`private final`** on every field.
- **No setters**.
- **A `final` class** (or a private constructor + factory) so subclasses can't break it.
- **Defensive copies** of mutable fields when receiving and returning them.
- **"Modifying" methods return a new object** (`withX`).

## 2. Are records fully immutable?

No. A record generates final fields, a constructor and `equals`/`hashCode`/`toString`, but it only locks references.

```java
public record Order(String id, List<String> items, Instant createdAt) {
    public Order {                         // compact constructor
        Objects.requireNonNull(id);
        items = List.copyOf(items);        // copy + unmodifiable
    }
    public Order withItem(String item) {
        var next = new ArrayList<>(items); next.add(item);
        return new Order(id, next, createdAt);
    }
}
```

Without `List.copyOf`, the caller still holds the original list and `list.add(...)` changes the record.

## 3. How does `List.copyOf` differ from `unmodifiableList`?

| Criterion | `List.copyOf` | `Collections.unmodifiableList` |
|---|---|---|
| Copies data | Yes | No, only a view |
| When the source changes | Unaffected | The view changes too |
| Accepts `null` | No | Yes |

`java.time` types (`Instant`, `LocalDate`) are already immutable; no copy needed. The old `Date` is mutable and must be copied.

## 4. How do records differ from hand-written classes?

- They can't extend another class (they already extend `java.lang.Record`) and are always `final`.
- No instance fields beyond the components.
- Accessors are `id()`, not `getId()`.
- In return: less code, fewer `equals` bugs.

## Summary

- `private final` + no setters + `final` class + defensive copies + `withX`.
- Immutable = thread-safe, safe keys, easy caching.
- Records are shallowly immutable; copy collections in the compact constructor.
- `List.copyOf` really copies; `unmodifiableList` is only a view.

## Follow-up questions

- **Can a record be a JPA entity?** Not a good fit: entities need a no-arg constructor, mutability and proxies. Records suit DTOs, value objects and projections.
- **Does sharing an immutable object across threads need `volatile`?** No, thanks to the `final` field guarantee in the Java Memory Model (as long as `this` doesn't escape the constructor).
- **Isn't creating a new object per change expensive?** Small objects are cheap for the young-generation GC; for large structures that change constantly, use a builder or a local mutable variable and freeze it at the end.
- **Trap:** "All fields `final` means immutable." A `final` field pointing to a mutable object still exposes changeable state.

::::deep[Jackson and records]
Jackson 2.12+ deserializes records directly through the canonical constructor, with no setters or no-arg constructor.
::::
