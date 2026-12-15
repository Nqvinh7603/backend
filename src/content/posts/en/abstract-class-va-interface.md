---
title: "Abstract class or interface: choosing the abstraction and avoiding half-built objects"
description: "Why callers should depend on a contract rather than a concrete implementation; how to choose between an interface, an abstract class, a sealed interface and composition; object initialization order and the overridable-call-in-constructor trap (including Java 25's new fix); how to review a class hierarchy an AI wrote."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [abstract-class, interface, default-method, sealed-interface, initialization-order]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · **4. Abstract classes and interfaces** · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  Q{"What do the<br/>implementations share?"} -->|only a contract| I["Interface"]
  Q -->|state + a skeleton| A["Abstract class"]
  Q -->|a fixed set of variants| S["Sealed interface"]
  Q -->|a few helper functions| C["Composition"]
```

- When callers depend on a **contract** ("what can be done"), you can swap or mock the implementation without touching them.
- Interface: a stateless contract, a class can implement many; abstract class: an unfinished parent with fields and constructors, only one per class.
- Interfaces have `default`, `static` and `private` methods; two clashing defaults force the class to override.
- Initialization: static before instance, parent before child; a parent constructor calling an override shows the child its `null` fields.
- Reviewing an AI-written hierarchy: look for `UnsupportedOperationException`, overridable calls in constructors, `Base…` classes that only hold helpers.

**Read on if:** you're splitting a `PaymentGateway`, `Notifier` or repository into several implementations, or about to review a class hierarchy an AI generated.
:::

::::sheet
### Two tools for abstraction
**Abstraction** keeps the behaviour callers need and hides the implementation. Neither can be instantiated directly with `new`.

| | Abstract class | Interface |
| --- | --- | --- |
| Instance fields, constructor | Yes | No |
| Inheritance | `extends` one | `implements` many |
| Use when | One family sharing code | A shared capability |

### The modern interface
"Interfaces only have abstract methods" was true up to Java 7. Java 8 added **`default`** and `static`, Java 9 `private`; still no instance state.

```java
interface Notifier {
    int MAX_RETRY = 3;  // public static final
    void send(String to, String msg);
    default void sendAll(List<String> to,
                         String msg) {
        to.forEach(t -> send(t, msg));
    }
}
```

### Clashing default methods
Two interfaces with the same default method: the class **must override** it. Without a clash, a class method always wins ("**class wins**").

```java
class C implements A, B {
    @Override public String hello() {
        return A.super.hello() + B.super.hello();
    }
}
```

### Sealed interfaces
Java 17: only classes listed in `permits` may implement it, so the compiler checks the **`switch` is exhaustive**, no `default` needed.

- `sealed interface PaymentResult permits Success, Failure`
- Combine with records and switch pattern matching
- Add a new case: incomplete switches fail to compile

### Initialization order
**Static before instance, parent before child**, initializers before the constructor body. The static part runs once, when the class loads.

```mermaid
flowchart TD
  A["Parent static"] --> B["Child static"]
  B --> C["Parent fields + init block"]
  C --> D["Parent constructor"]
  D --> E["Child fields + init block"]
  E --> F["Child constructor"]
```

### Remember
- Backends favour interfaces: easy to swap implementations and mock.
- Default methods exist to evolve an already-public interface.
- Abstract classes have constructors, run through `super(...)`.
- A second `new Child()` runs only the instance part.
### Interview points
- Abstract class or interface? → Shared family state, or a contract.
- Two interfaces, same default method? → Must override, delegate via `A.super.hello()`.
- What do sealed interfaces give you? → Sum types, compiler-checked exhaustive switch.
### Common mistakes
- Parent constructor calls an overridden method: child field still `null`, NPE.
- Leaking `this` (listeners, threads) from inside a constructor.
- Thinking an abstract class must have at least one abstract method.
::::

## 1. The problem

`CheckoutService` calls `StripeClient` directly in 14 places. Adding VNPay means editing all 14, and every checkout test hits the Stripe sandbox, adding 6 minutes to CI. The first refactor moves shared code into `BasePaymentGateway`; on staging, `VnpayGateway` throws a `NullPointerException` at startup.

## 2. Key idea

Callers should only know the **contract**. Implementations can share in two ways: only the contract (**interface**), or state plus a processing skeleton (**abstract class**).

| | Interface | Abstract class |
| --- | --- | --- |
| Instance fields | No (constants only) | Yes |
| Constructor | No | Yes |
| Methods with bodies | `default`, `static`, `private` | Any |
| Per class | Many | One |

### 2.1 Which one?

Default to an interface. Move to a parent class only when the implementations really share state and a fixed skeleton.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Interface | component boundaries, mocking, unrelated classes with one capability (`Comparable`) | you just want a place to put shared code |
| Abstract class | one family sharing fields and a skeleton (**Template Method**) | a subclass has to "switch off" a parent method |
| Sealed interface | a fixed set of variants: payment results, order states | outsiders need to plug in implementations |
| Composition | reusing a few helper functions | |

### 2.2 In what order is an object built?

**Static before instance, parent before child.** But **dynamic dispatch** still picks the child's override, so a parent constructor calling an override makes it read child fields that are still `null`. That's the NPE in section 1.

## 3. In Java

```java
public interface PaymentGateway {                      // contract: no state
    PaymentResult charge(String orderId, BigDecimal amount);
    default boolean supportsRefund() { return false; } // evolve the API without breaking old classes
}

public abstract class HttpGateway implements PaymentGateway {
    private final ApiClient api;
    protected HttpGateway(ApiClient api) { this.api = api; }   // no overridable calls here
    public final PaymentResult charge(String orderId, BigDecimal amount) {
        return parse(api.post(buildRequest(orderId, amount)));  // Template Method
    }
    protected abstract ApiRequest buildRequest(String orderId, BigDecimal amount);
    protected abstract PaymentResult parse(ApiResponse response);
}

public sealed interface PaymentResult permits Success, Failure { }
// switch (result) { case Success s -> ...; case Failure f -> ...; }  // compiler checks every case
```

Other languages: C# has both `interface` (with default methods) and `abstract class`; Go has only implicit interfaces and struct embedding.

::::deep[Clashing defaults, and Java 25's fix for the constructor trap]
If two interfaces both have `default String hello()`, the compiler forces the class to override; call each one with `A.super.hello()`. Without a clash, a class method always beats a default.

Three fixes for the constructor trap:

- Constructors only call `private`, `static` or `final` methods.
- Pass a precomputed value through `super(value)`, or use a factory method that runs the subclass-dependent step **after** construction.
- Java 25 lets you write statements before `super()` (flexible constructor bodies): `Child(String n) { this.name = n; super(); }`. Only fields **without an initializer** can be assigned there.

`javac -Xlint:this-escape` warns when a constructor of a `public` class calls an overridable method.
::::

## 4. Working with AI

**Hand to AI:** drawing a class diagram from existing code, generating a `FakeGateway` for tests, writing one contract test that runs against every implementation.

**Check yourself in AI-written code:**

- [ ] Callers take the interface, not a concrete class or a `Base…` class.
- [ ] No method throws `UnsupportedOperationException` or has an empty body just to "satisfy the contract".
- [ ] Constructors don't call overridable methods; `-Xlint:this-escape` shows no new warnings.
- [ ] A closed set of variants uses `sealed`, and no `switch` has a `default` that swallows new variants.

## 5. Exercises

### Exercise 1: Review the AI's `BaseNotifier`

The AI's PR description: "Refactor only, no behavior change." On staging, `EmailNotifier` throws a `NullPointerException` at startup. Find the bug, name a test that proves it, fix it.

```java
abstract class BaseNotifier {
    private final String template;
    protected BaseNotifier() { this.template = loadTemplate(); }
    protected abstract String loadTemplate();
}

class EmailNotifier extends BaseNotifier {
    private final Path templateDir = Path.of("/etc/notify");
    @Override protected String loadTemplate() {
        try { return Files.readString(templateDir.resolve("email.txt")); }
        catch (IOException e) { throw new UncheckedIOException(e); }
    }
}
```

::::deep[Solution 1]
The `BaseNotifier` constructor runs before `templateDir` is assigned, but dispatch still calls `EmailNotifier.loadTemplate()`. `templateDir` is still `null`, so `resolve` throws. Test: a unit test that only does `new EmailNotifier()` fails.

Fixes:

- The subclass reads the file and calls `super(template)`, or use a factory `EmailNotifier.create(dir)`.
- Better: drop the parent. The template is data; pass a `TemplateLoader` in through composition.

The PR description is wrong too: changing initialization order is a behavior change.
::::

### Exercise 2: Choose between two designs

A hotel has receptionists and housekeepers; only housekeepers get rooms assigned. The AI offers two designs: (A) abstract class `Employee` with `assign(Room)`, and `Receptionist` overrides it with `throw new UnsupportedOperationException()`; (B) `Employee` implements `Payable`, and only `Housekeeper` also implements `RoomAssignable`. Pick one, give the reason and the condition that would flip it.

::::deep[Solution 2]
Pick **B**. In A, `Receptionist` takes on a contract it can't keep: a caller holding an `Employee` can't tell whether `assign` is safe (breaks Liskov and Interface Segregation). In B, only `RoomAssignable` implementers get rooms, and `payroll()` needs no `if` on employee type.

The choice flips if every employee type handles rooms: then `assign` belongs to the shared contract. If pay rules depend on the employment contract rather than the type, extract a `SalaryPolicy` and use composition.
::::

## Summary

- Callers depend on an interface by default; an abstract class only when one family shares state and a skeleton.
- Interfaces have no state; clashing defaults force an override that calls `A.super.method()`.
- Sealed + record + `switch`: the compiler checks every case.
- Static before instance, parent before child; never call overridable methods from a constructor.
- A method that throws `UnsupportedOperationException` signals a wrong contract.

Further reading: [SOLID with Java examples](/en/posts/solid-voi-vi-du-java).

## Useful phrases for interviews

- "I **code against interfaces**, so the implementation can be swapped or mocked in tests."
- "With a **sealed hierarchy**, the compiler forces every switch to handle all cases."
- "I never **call an overridable method from a constructor**, because the subclass fields aren't initialized yet."
- "I use an **abstract class** when subclasses share state and code, and an **interface** for a capability that unrelated classes can have."
- "A **default method** lets you evolve a published interface without breaking existing implementations."
- "**Static before instance, parent before child, initializers before the constructor body**: that's the initialization order."
- "An abstract class may have **no abstract methods at all**; sometimes it only exists to forbid direct instantiation."
- "When two interfaces bring the same default method, the class must override it and can delegate with **`A.super.method()`**."
