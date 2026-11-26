---
title: "What are Java's four access modifiers, and where exactly is protected accessible?"
level: junior
access: free
order: 20
tags: [oop, encapsulation, access-modifier]
posts: [lap-trinh-huong-doi-tuong]
related: [oop-four-pillars-java, java-class-object-constructor]
---

## Short answer

From narrowest to widest: `private` (the class only), package-private/default (same package), `protected` (same package + subclasses in other packages), `public` (everywhere). The classic trap: a subclass in another package can access a `protected` member only **through a reference of its own type** (or a subtype), not through a variable typed as the parent.

## Deep dive

| Modifier | Same class | Same package | Subclass, other package | Elsewhere |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (with a condition) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

```java
package a;
public class Animal { protected int age; }

package b;
public class Dog extends a.Animal {
    void test(Dog other, a.Animal any) {
        age = 1;          // OK: this object's own
        other.age = 2;    // OK: reference typed Dog
        // any.age = 3;   // Compile error: Animal could be a Cat
    }
}
```

Why: `protected` lets a subclass touch the part it inherited, not read the state of a sibling class (Cat) just because they share a parent.

In practice: fields are almost always `private`; package-private is great for hiding implementation in package-by-feature (only the module's API is `public`); use `protected` sparingly because it is public API for every subclass.

## Tips & follow-ups

- An override cannot reduce visibility (`public` cannot become `protected`).
- Top-level classes can only be `public` or package-private.
- Senior point: combine package-private with Java modules (`exports`) to enforce module boundaries instead of making everything `public`.
- **Common misconception:** "`protected` means subclasses only." The same package also has access, so it is wider than default.
