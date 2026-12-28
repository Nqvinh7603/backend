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

From narrow to wide: `private`, default (same package), `protected` (adds subclasses in other packages), `public`. A subclass in another package can use a `protected` member only through a reference of its own type.

```mermaid
flowchart TD
  B["Subclass in other package<br/>uses protected member"] --> Q["Through which reference type?"]
  Q -->|"its own type, this"| OK["Allowed"]
  Q -->|"parent type"| NO["Compile error"]
```

**3 points to say:**

1. `private` < default < `protected` < `public`.
2. `protected` is also open to the same package.
3. Fields are almost always `private`.

## 1. What each of the four access modifiers allows

Declare `private int age` in `Animal` and only code inside `Animal` can read it. Drop the word `private` and write nothing, and every class in the package can. `protected` adds subclasses in other packages, and `public` lets everyone in.

| Modifier | Same class | Same package | Subclass, other package | Elsewhere |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (conditionally) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

## 2. Accessing `protected` from a subclass in another package

This example explains "conditionally" in the table. `age` is `protected`, and `Dog` lives in a different package from `Animal`:

```java
public class Dog extends a.Animal {          // different package from Animal
    void test(Dog other, a.Animal any) {
        age = 1;        // OK: this's own
        other.age = 2;  // OK: a Dog reference
        any.age = 3;    // compile error: an Animal might be a Cat
    }
}
```

The first two lines touch the `age` of a `Dog`, so they are allowed. On the last one the compiler only knows that `any` is an `Animal`, and `Dog` has no right to change a `Cat`'s data just because they share a parent.

## 3. Which access modifier to choose

Keep fields `private`. Leave the modifier off classes and methods used only within the package, and save `public` for what others are meant to call. Use `protected` sparingly: a subclass anywhere may be relying on that member, which makes it hard to change later.

## Follow-up questions

- **Can an override narrow access?** No, `public` can't become `protected`.
- **When is a `private` constructor used?** Singletons, utility classes, or forcing creation through a static factory.
- **Trap:** Many people remember `protected` as "subclasses only" and assume it is tighter than default. Classes in the same package can get in too, so it is wider.
