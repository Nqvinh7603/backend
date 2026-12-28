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

An immutable class can't change once created: `private final` fields, a `final` class, no setters, and copies of anything changeable, such as a `List`.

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

## 1. Copy the list in the constructor with `List.copyOf`

Some code calls `new Order("A1", items)` and a few lines later runs `items.clear()` to reuse the list. If `Order` stored the list it was given, the new order is now empty too. A `final` field doesn't help, because all it does is keep pointing at that same list.

```java
record Order(String id, List<String> items) {
    Order { items = List.copyOf(items); } // copy, can't be changed
}
```

This compact constructor copies the list before the field is set, so `Order` no longer has anything to do with the caller's list. Without that line a record is only shallowly immutable. See also [How is a record different from a class](https://steelreed.com/en/interview/java-core/java-record-vs-class/).

## 2. Writing an immutable class without a record

A record gives you the first three lines for free. In a normal class you handle all five:

- Every field `private final`.
- No setters.
- A `final` class, so a subclass can't add a way to change it.
- Copy changeable fields, both when taking them in and when handing them out.
- "Change" methods return a new object.

## 3. How `List.copyOf` differs from `Collections.unmodifiableList`

`Collections.unmodifiableList(items)` stops whoever holds it from calling `add`, but the old list is still underneath. When the owner of `items` adds one more, it grows by one as well. `List.copyOf` makes a separate list, so that is the one to use in a constructor. Keep in mind that it throws `NullPointerException` if an element is `null`.

## Follow-up questions

- **Isn't a new object per change expensive?** Small objects are very cheap for the GC. For large data that changes constantly, collect the changes in a builder and create the object once.
- **Does `LocalDate` need copying?** No, `java.time` classes are already immutable.
- **Trap:** `List.copyOf` copies the list, not the elements. If they have setters, `order.items().get(0).setPrice(0)` still changes the order.
