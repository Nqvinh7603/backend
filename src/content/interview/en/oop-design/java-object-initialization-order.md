---
title: "What is Java's object initialization order, and why not call overridable methods from a constructor?"
level: mid
access: free
order: 160
subtopic: oop-basics
tags: [oop, constructor, initialization]
posts: [abstract-class-va-interface, template-method-va-composition, observer-pattern-va-spring-event]
related: [java-class-object-constructor, observer-pattern-pitfalls]
---

## Short answer

On the first `new Child()`: **the parent's statics, then the child's** (once, when the class is initialized). Then for each object: **parent instance fields/blocks → parent constructor → child instance fields/blocks → child constructor**. Because the parent constructor runs **before the child's fields are assigned**, calling a method the child overrides from the parent constructor runs child code on **a half-built object**: it sees `null`, `0`, even `final` fields without their values.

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

## Summary

- Parent statics → child statics (once); then parent instance → parent constructor → child instance → child constructor.
- The parent constructor runs before child fields are assigned.
- Don't call overridable methods from constructors.
- Don't leak `this` from a constructor.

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
