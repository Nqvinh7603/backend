---
title: "How do you write an immutable class? Is a record fully immutable?"
level: mid
access: free
order: 450
subtopic: classes-enums-records
tags: [immutability, record, design]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, equals-hashcode-contract, java-string-immutability-string-pool, java-record-vs-class]
quiz:
  question: "`record Order(List<String> items) {}`. The caller passes an `ArrayList` and then `add`s to that list. Does `order.items()` change?"
  options:
    - "No: record fields are `final`, so it is fully immutable"
    - "No: the compiler copies every collection when the record is built"
    - "Compile error: records cannot take a mutable `List`"
    - "Yes: records are only shallowly immutable; copy with `List.copyOf`"
  answer: 3
  why: "A record only makes the field `final`; it still points at the caller's list. Copy defensively with `List.copyOf` in the compact constructor to be truly immutable."
---

## Short answer

An immutable class needs **`private final` fields, no setters, a `final` class**, **defensive copies** of mutable fields, and "modifying" methods that return a **new object**. **A record is only shallowly immutable**: a mutable `List` component can still be changed from outside.

```mermaid
flowchart TD
  A["Caller passes a List"] -->|"List.copyOf in constructor"| B["private final field"]
  A -->|"caller edits original list"| E["Object unchanged"]
  B --> C["Getter returns<br/>unmodifiable list"]
  B -->|"withItem"| D["Returns new object"]
```

**3 points to say:**

1. Five rules: **`private final` fields**, no setters, **`final` class**, **defensive copies** in and out, "modifying" methods return a **new object** (`withX`).
2. In return you get **free thread safety**, safe `HashMap` keys and easy caching.
3. **Records are only shallowly immutable**: copy collections with **`List.copyOf`** in the compact constructor; `unmodifiableList` is just a view.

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

Without `List.copyOf`, the caller still holds the original list and `list.add(...)` changes the record. How records differ from normal classes, and whether they can be entities, is in [What is a record and how does it differ from a class](/en/interview/java-core/java-record-vs-class/).

## 3. How does `List.copyOf` differ from `unmodifiableList`?

| Criterion | `List.copyOf` | `Collections.unmodifiableList` |
|---|---|---|
| Copies data | Yes | No, only a view |
| When the source changes | Unaffected | The view changes too |
| Accepts `null` | No | Yes |

`java.time` types (`Instant`, `LocalDate`) are already immutable; no copy needed. The old `Date` is mutable and must be copied.

## Follow-up questions

- **Does sharing an immutable object across threads need `volatile`?** No, thanks to the `final` field guarantee in the Java Memory Model (as long as `this` doesn't escape the constructor).
- **Isn't creating a new object per change expensive?** Small objects are cheap for the young-generation GC; for large structures that change constantly, use a builder or a local mutable variable and freeze it at the end.
- **Trap:** "All fields `final` means immutable." A `final` field pointing to a mutable object still exposes changeable state.

::::deep[Jackson and records]
Jackson 2.12+ deserializes records directly through the canonical constructor, with no setters or no-arg constructor.
::::
