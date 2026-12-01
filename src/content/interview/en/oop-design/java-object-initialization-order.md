---
title: "What is Java's object initialization order, and why not call overridable methods from a constructor?"
level: mid
access: free
order: 170
subtopic: oop-basics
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
---

## Short answer

On the first `new Child()`: **parent statics, then child statics** (once). Then for every object: **parent instance → parent constructor → child instance → child constructor**.

```mermaid
flowchart TD
  A["Parent static"] --> B["Child static"]
  B -->|"each object"| C["Parent instance:<br/>fields, blocks"]
  C --> D["Parent constructor"]
  D --> E["Child instance:<br/>fields, blocks"]
  E --> F["Child constructor"]
```

**3 points to say:**

1. Statics run **once** when the class is initialized, **parent before child**.
2. The parent constructor runs **before the child's fields are assigned**: an overridden method called from it sees `null`, `0`, even for `final` fields.
3. **Never call overridable methods from a constructor**, and don't let `this` escape.

## 1. What is the full order?

1. Static fields + static blocks of `Parent`, then of `Child` (in source order).
2. The object is allocated and every field gets its default (`null`, `0`, `false`).
3. The `Child` constructor calls `super(...)` → `Parent` field initializers + instance blocks → `Parent` constructor body.
4. `Child` field initializers + instance blocks → `Child` constructor body.

## 2. How does calling an overridable method in a constructor break?

```java
class Parent {
    Parent() { init(); }                       // dangerous
    void init() {}
}
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.add("x"); }  // NPE: items isn't assigned yet
}
```

## 3. What is "this escape"?

The same root problem: leaking `this` before the constructor finishes.
- `eventBus.subscribe(this)`, or starting a thread that uses `this`, in a constructor.
- Another thread may call the listener **before the fields are assigned**.
- The JMM visibility guarantee for `final` fields only holds when the constructor finishes **without `this` escaping**.

## 4. How do you fix it?

- **Constructors only assign fields**.
- Polymorphic logic or registration goes in **a static factory** (`create()` builds first, then `subscribe`s), an explicit `init()`, or Spring's `@PostConstruct` / `SmartInitializingSingleton`.
- If you must call a method from the constructor, make it **`private` or `final`**.

## Follow-up questions

- **Does the rule have a name?** Effective Java: "Constructors must not invoke overridable methods".
- **Does the compiler warn?** Since JDK 21, `javac -Xlint:this-escape` warns (only for classes subclassable from other packages).
- **When does a static block run?** When the class is **initialized** (first use), not when it's loaded.
- **Trap:** "A `final` field always has its value when read." Read while the parent constructor runs, it still shows the default.

::::deep[Java 25: assigning fields before super(...)]
Since Java 25 ([JEP 513](https://openjdk.org/jeps/513), flexible constructor bodies), a subclass can assign its fields **before** `super(...)`:

```java
Child(String name) { this.name = name; super(); }
```

The field must not have an initializer. The prologue (code before `super`) then runs from child up to parent, and constructor bodies run from parent down to child, so an overridable method called from the parent constructor sees the right value.
::::
