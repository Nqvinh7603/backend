---
title: "What is Java's object initialization order, and why not call overridable methods from a constructor?"
level: mid
access: pro
order: 170
subtopic: oop-basics
tier: extended
tags: [oop, constructor, initialization]
posts: [abstract-class-va-interface, template-method-va-composition, observer-pattern-va-spring-event]
related: [java-class-object-constructor, observer-pattern-pitfalls]
quiz:
  question: "`Parent`'s constructor calls `init()`. `Child` has a field `List<String> items = new ArrayList<>()` and overrides `init()` to call `items.size()`. What does `new Child()` do?"
  options:
    - "Runs fine, because child fields are always assigned first"
    - "Compile error, because constructors cannot call methods"
    - "`NullPointerException`: `items` is not assigned yet when the parent constructor runs"
    - "`Parent`'s `init()` is called instead of `Child`'s"
  answer: 2
  why: "The parent constructor runs before child fields are assigned, yet the call still dispatches to the child's override, which sees `items` as `null`. That is why constructors should not call overridable methods."
  wrong:
    - "The order is the opposite: the parent constructor finishes before child fields are assigned."
    - "Java allows method calls in a constructor, even overridable ones; the compiler raises no error."
    - "The object being built is a `Child`, so the call still dispatches to the overridden `init()`, even inside the parent constructor."
---

## Short answer

On first use of the class: **parent statics, then child statics** (once). For each new object: **parent fields → parent constructor → child fields → child constructor**.

```mermaid
flowchart TD
  A["Parent static"] --> B["Child static"]
  B -->|"each object"| C["Parent instance:<br/>fields, blocks"]
  C --> D["Parent constructor"]
  D --> E["Child instance:<br/>fields, blocks"]
  E --> F["Child constructor"]
```

**3 points to say:**

1. Statics run once, parent before child.
2. The parent constructor runs before child fields are set.
3. Never call overridable methods from a constructor.

## 1. What is the full order?

Like building a house: the foundation (parent) comes before the upper floor (child); while the foundation is poured, the upper floor is empty.
1. Statics of `Parent`, then `Child`, once.
2. Allocate the object; every field gets its default (`null`, `0`).
3. `Parent` fields and constructor.
4. `Child` fields and constructor.

## 2. How does calling an override from a constructor break?

```java
class Parent { Parent() { init(); } void init() {} }
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.size(); }   // NPE: items not set yet
}
```

The call still runs the child's version, but the child's fields are still `null`, even `final` ones.

## 3. How do you fix it?

- **Constructors only assign fields**.
- Polymorphic logic runs after creation: through a static factory (`create()`), or `@PostConstruct` in Spring.
- Don't leak `this` from a constructor (registering listeners, starting threads): another thread may use a half-built object.

## Follow-up questions

- **Does the compiler warn?** Since JDK 21, `javac -Xlint:this-escape` warns about this case.
- **When do static blocks run?** On first use of the class, not on loading.
- **Trap:** "A `final` field always has its value when read." Read while the parent constructor runs, it still shows the default.
