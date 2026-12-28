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

On first use of the class, parent statics run, then child statics, once only. Each new object then goes: parent fields, parent constructor, child fields, child constructor.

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

## 1. The four steps of the first `new Child()`

The first `new Child()` line in a program sets off four steps:

1. Run the statics of `Parent`, then those of `Child`.
2. Allocate the object; every field gets its default (`null`, `0`).
3. Assign the `Parent` fields, run the `Parent` constructor.
4. Assign the `Child` fields, run the `Child` constructor.

Every later `new Child()` starts at step 2.

## 2. A parent constructor calling an override causes a `NullPointerException`

```java
class Parent { Parent() { init(); } void init() {} }
class Child extends Parent {
    private final List<String> items = new ArrayList<>();
    @Override void init() { items.size(); }   // NPE: items not set yet
}
```

The object being built is a `Child`, so `init()` called from the `Parent` constructor still runs the `Child` version. But we are only at step 3, and `items` is assigned in step 4, even though it is `final`.

## 3. Call `init()` after the constructor has finished

A constructor should only assign fields. Work that needs a subclass method belongs after the object is complete: in a static factory such as `create()`, or in `@PostConstruct` for a Spring bean. If you can't change the parent, since Java 25 the child constructor may assign `items` before calling `super()`, as long as the field has no value at its declaration.

Don't hand out `this` while still in the constructor either, for example by registering a listener or starting a thread, because another thread may use the unfinished object.

## Follow-up questions

- **Does the compiler warn?** Since JDK 21, `javac -Xlint:this-escape` warns about this case.
- **When do static blocks run?** On first use of the class, not on loading.
- **Trap:** A `final` field still reads as `null` while the parent constructor is running. Only constants such as `final int MAX = 10` are always right, because the compiler copies the value to where it is used.
