---
title: "What are Java's four access modifiers, and where exactly is protected accessible?"
level: junior
access: free
order: 130
subtopic: oop-basics
tags: [oop, encapsulation, access-modifier]
posts: [lap-trinh-huong-doi-tuong]
related: [oop-four-pillars-java, java-class-object-constructor]
quiz:
  question: "`package a; public class Base { protected int x; }` and `package b; class Sub extends Base`. Inside a method of `Sub`, which line fails to compile?"
  options:
    - "`this.x = 1;`"
    - "`Sub s = new Sub(); s.x = 1;`"
    - "`super.x = 1;`"
    - "`Base b = new Base(); b.x = 1;`"
  answer: 3
  why: "A subclass in another package can reach a `protected` member only through a reference of its own type (or a subtype). Through a variable of type `Base` it cannot."
  wrong:
    - "`x` is inherited, so `Sub` may use it on its own object even though `Base` is in another package."
    - "`s` has type `Sub`, the very class doing the access, so `protected` allows it."
    - "`super.x` is still a field of the current object, the part inherited from `Base`, so it is legal."
---

## Short answer

From narrow to wide: **`private`**, **default** (same package), **`protected`** (adds subclasses in other packages), **`public`**. The trap: a subclass in another package uses `protected` members **only through a reference of its own type**.

```mermaid
flowchart TD
  B["Subclass in other package<br/>uses protected member"] --> Q["Through which reference type?"]
  Q -->|"its own type, this"| OK["Allowed"]
  Q -->|"parent type"| NO["Compile error"]
```

**3 points to say:**

1. `private` < default < `protected` < `public`.
2. `protected` is also open to the same package.
3. Fields are always `private`.

## 1. Where can each modifier be accessed from?

Like rooms in a house: the bedroom (`private`), the living room for the household (default), the family altar room for all relatives (`protected`), the front yard for everyone (`public`).

| Modifier | Same class | Same package | Subclass, other package | Elsewhere |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (conditionally) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

## 2. What does "conditionally" mean?

```java
public class Dog extends a.Animal {          // different package from Animal
    void test(Dog other, a.Animal any) {
        age = 1;        // OK: this's own
        other.age = 2;  // OK: a Dog reference
        any.age = 3;    // compile error: an Animal might be a Cat
    }
}
```

A subclass may touch only "its own" part, not read a sibling's state just because they share a parent.

## 3. How are they used in practice?

- **Fields**: almost always `private`.
- **Default (package-private)**: hide a module's internals; only its API is `public`.
- **`protected`**: use sparingly, since every subclass depends on it.

## Follow-up questions

- **Can an override narrow access?** No: `public` can't become `protected`.
- **When is a `private` constructor used?** Singletons, utility classes, or forcing creation through a static factory.
- **Trap:** "`protected` is only for subclasses." The same package can access it too; it is wider than default.
