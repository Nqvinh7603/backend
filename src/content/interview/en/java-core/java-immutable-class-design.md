---
title: "How do you write an immutable class? Is a record fully immutable?"
level: mid
access: free
order: 250
tags: [immutability, record, design]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, equals-hashcode-contract, java-string-immutability-string-pool]
---

## Short answer

Make fields `private final`, provide no setters, make the class `final` (or use a private constructor plus factory) so subclasses cannot break it, defensively copy every mutable field on the way in and out, and make "modifying" methods return new objects (`withX`). Immutable objects are thread-safe for free, safe as `HashMap` keys, easy to cache and easy to reason about. A record generates final fields, constructor, `equals`/`hashCode`/`toString`, but is only shallowly immutable: a mutable `List` component can still be changed from outside.

## Deep dive

```java
public record Order(String id, List<String> items, Instant createdAt) {
    public Order {                                  // compact constructor
        Objects.requireNonNull(id);
        items = List.copyOf(items);                 // defensive copy + immutable
    }
    public Order withItem(String item) {
        var next = new ArrayList<>(items); next.add(item);
        return new Order(id, next, createdAt);
    }
}
```

Without the copy, the caller keeps a reference to the original list, and `list.add(...)` after construction changes the "immutable" state. `List.copyOf` both copies and returns an unmodifiable list; `Collections.unmodifiableList` is only a view, so it changes when the source list changes.

`java.time` types (`Instant`, `LocalDate`) are already immutable and need no copy; the legacy `Date` is mutable and must be copied.

Records differ from a hand-written class: they cannot extend another class (they already extend `java.lang.Record`), are always `final`, cannot add instance fields beyond components, and accessors are `id()` rather than `getId()`. In exchange: less code and fewer `equals` bugs.

Cost: every "change" allocates a new object. For small objects young-generation GC makes this very cheap; for large structures changing constantly, use a builder or a local mutable variable and freeze at the end.

## Tips & follow-ups

- Follow-up: "Can a record be a JPA entity?" → not a good fit (entities need a no-arg constructor, mutability, proxies); records suit DTOs, value objects and projections.
- Senior angle: sharing immutable objects across threads needs no `volatile` or locks, thanks to the `final` field guarantees of the Java Memory Model (as long as `this` does not escape the constructor).
- Jackson 2.12+ deserializes records directly.
- **Common misconception:** "`final` on every field means immutable." A `final` field pointing to a mutable object still exposes changeable state.
