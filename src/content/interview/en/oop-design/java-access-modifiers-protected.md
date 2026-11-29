---
title: "What are Java's four access modifiers, and where exactly is protected accessible?"
level: junior
access: free
order: 120
subtopic: oop-basics
tags: [oop, encapsulation, access-modifier]
posts: [lap-trinh-huong-doi-tuong]
related: [oop-four-pillars-java, java-class-object-constructor]
---

## Short answer

From narrowest to widest: **`private`** (the class only), **package-private/default** (the same package), **`protected`** (the same package + subclasses in other packages), **`public`** (everywhere). The classic gotcha: a subclass in another package can access a `protected` member **only through a reference of its own type** (or a subtype), **not through a parent-typed variable**.

## 1. Where does each modifier allow access?

| Modifier | Same class | Same package | Subclass in another package | Elsewhere |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (conditionally) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

## 2. What does "conditionally" mean?

```java
package a;
public class Animal { protected int age; }

package b;
public class Dog extends a.Animal {
    void test(Dog other, a.Animal any) {
        age = 1;          // OK: this object's own
        other.age = 2;    // OK: a Dog-typed reference
        any.age = 3;      // compile error: the Animal might be a Cat
    }
}
```

`protected` lets a subclass access **the part it inherited itself**, not read the state of a sibling class (Cat) just because they share a parent.

## 3. Which modifiers do you use in practice?

- **Fields**: almost always `private`.
- **Package-private**: great for hiding implementations in package-by-feature layouts; only the module's API is `public`.
- **`protected`**: use sparingly, because it's part of **the public API for every subclass**.

## 4. What other rules are worth remembering?

- **Overrides can't narrow access** (`public` can't become `protected`).
- **Top-level classes** can only be `public` or package-private.

## Summary

- `private` < default < `protected` < `public`.
- `protected` = same package + subclasses in other packages.
- Subclasses elsewhere access it only through references of their own type.
- `private` fields; module boundaries through package-private.

## Follow-up questions

- **How do you enforce module boundaries?** Package-private + Java modules (`exports`), rather than making everything `public`.
- **Why not overuse `protected`?** Every subclass, even outside the package, depends on it; changing it breaks them.
- **When is a `private` constructor used?** Singletons, utility classes with only static methods, or forcing creation through a static factory (`User.of(...)`).
- **Trap:** "`protected` is only for subclasses." The same package has access too; it's wider than default.
