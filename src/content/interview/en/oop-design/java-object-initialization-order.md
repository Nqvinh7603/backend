---
title: "What is Java's object initialization order, and why not call overridable methods from a constructor?"
level: mid
access: free
order: 60
tags: [oop, constructor, initialization]
posts: [abstract-class-va-interface, template-method-va-composition, observer-pattern-va-spring-event]
related: [java-class-object-constructor, observer-pattern-pitfalls]
---

## Short answer

On the first `new Child()`: the parent's statics, then the child's statics (once, when the class is initialized); then for each object: parent instance fields/blocks → parent constructor → child instance fields/blocks → child constructor. Because the parent constructor runs before the child's fields are assigned, calling a method the child overrides from the parent constructor runs child code on a half-built object: it sees `null`, `0`, even unassigned `final` fields.

## Deep dive

```java
class Parent {
    Parent() { init(); }              // dangerous
    void init() {}
}
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.add("x"); } // NPE: items not assigned yet
}
```

The full order:
1. Static fields + static blocks of `Parent`, then of `Child` (in source order).
2. Allocate the object; every field gets its default value (`null`, `0`, `false`).
3. `Child`'s constructor calls `super(...)` → `Parent`'s field initializers + instance blocks → `Parent`'s constructor body.
4. `Child`'s field initializers + instance blocks → `Child`'s constructor body.

### "This escape" — the same root problem
Calling `eventBus.subscribe(this)` or starting a thread that uses `this` inside a constructor also leaks an unfinished object. Another thread can invoke the listener before fields are set, and the JMM's visibility guarantee for `final` fields only holds if `this` doesn't escape before the constructor finishes.

Fixes: constructors only assign fields; put polymorphic logic or registration in a static factory (`create()` builds the object, then subscribes), an explicit `init()`, or in Spring `@PostConstruct` / `SmartInitializingSingleton`. If you must call something from a constructor, make it `private` or `final`. Since Java 25 (JEP 513, flexible constructor bodies) a subclass can also assign its own fields *before* `super(...)`: `Child(String name) { this.name = name; super(); }`, as long as that field has no initializer. Prologues (code before `super`) then run child to parent, and constructor bodies run parent to child.

## Tips & follow-ups

- Effective Java: "Constructors must not invoke overridable methods" — citing it earns points.
- Since JDK 21, `javac -Xlint:this-escape` warns when a constructor calls an overridable method (only for classes a subclass in another package could extend).
- Common follow-up: when do static blocks run? When the class is *initialized* (first active use), not merely loaded.
- **Common misconception:** "A `final` field always has its value when read." Read while the parent constructor runs, it still holds the default.
