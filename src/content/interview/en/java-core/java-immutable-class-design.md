---
title: "How do you write an immutable class? Is a record fully immutable?"
level: mid
access: pro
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
  wrong:
    - "`final` only locks the field's reference; the list it points to can still change."
    - "The generated canonical constructor just assigns the reference to the field; it copies nothing."
    - "A record component can be of any type; the compiler neither knows nor checks whether a list is mutable."
---

## Short answer

An immutable class **can't change once created**: `private final` fields, no setters, a `final` class, and **copies** of changeable fields like `List`.

```mermaid
flowchart TD
  A["Caller passes a List"] -->|"List.copyOf in constructor"| B["private final field"]
  A -->|"caller edits original list"| E["Object unchanged"]
  B --> C["Getter returns<br/>unmodifiable list"]
  B -->|"withItem"| D["Returns new object"]
```

**3 points to say:**

1. To "change" it, return a new object (`withX`).
2. Threads can share it without locks.
3. A record still needs `List.copyOf` for a list inside.

## 1. What are the five rules?

Like a printed receipt: to change it you print a new one, you don't scribble on the old one.

- Every field `private final`.
- No setters.
- A `final` class so subclasses can't break it.
- Copy changeable fields when taking them in and handing them out.
- "Change" methods return a new object.

## 2. Why does a record still need a copy?

`final` locks the variable, not the list it points to. If the caller keeps the original list, it can still change it.

```java
record Order(String id, List<String> items) {
    Order { items = List.copyOf(items); } // copy, can't be changed
}
```

For how records differ from classes, see [How is a record different from a class](https://steelreed.com/en/interview/java-core/java-record-vs-class/).

## 3. How is `List.copyOf` different from `unmodifiableList`?

| | `List.copyOf` | `Collections.unmodifiableList` |
|---|---|---|
| Copies the data | Yes | No, just a "window" onto it |
| When the original changes | No effect | Changes too |

## Follow-up questions

- **Isn't a new object per change expensive?** Small objects are cheap for the GC; large data that changes constantly uses a builder.
- **Does `LocalDate` need copying?** No, `java.time` classes are already immutable.
- **Trap:** "All `final` fields means immutable." A `final` field pointing to a changeable list can still change.
