---
title: "Abstract class or interface: choosing the abstraction and avoiding half-built objects"
description: "CheckoutService calls StripeClient directly in 14 places, and now VNPay has to be added. Going through that split shows when an interface is enough, when an abstract class is worth it, and why a parent constructor must not call the child's methods."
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
Callers should only know an interface, so you can swap the implementation and write tests without touching them. Keep abstract classes for implementations that really share data and the same steps. If all you want is to reuse a few functions, passing in an object is enough. In a parent class constructor, never call a method that a subclass can override.
:::

::::sheet
### Abstract class and interface compared
Both hide the implementation, and neither can be created with `new`.

| | Abstract class | Interface |
| --- | --- | --- |
| Instance fields, constructor | Yes | No |
| Inheritance | `extends` one | `implements` many |
| Use when | Subclasses share data | Callers need a contract |

### Default, static and private interface methods
Java 8 added `default` and `static`, and Java 9 added `private`. Interfaces still have no fields for each object.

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

### Two interfaces with the same default method
A class that implements both must override it. If its parent class already has that method, Java uses the parent's.

```java
class C implements A, B {
    @Override public String hello() {
        return A.super.hello() + B.super.hello();
    }
}
```

### Sealed interfaces and exhaustive switch
Only classes listed in `permits` may implement a **sealed interface** (Java 17). The compiler then checks that a `switch` covers every case.

- `sealed interface PaymentResult permits Success, Failure`
- Often used with records and pattern matching
- A `switch` that misses a new type won't compile

### Initialization order of parent and child classes
Java runs the static parts first, then finishes the parent's part before the child's. Static parts run once, when the class is first used.

```mermaid
flowchart TD
  A["Parent static"] --> B["Child static"]
  B --> C["Parent fields + init block"]
  C --> D["Parent constructor"]
  D --> E["Child fields + init block"]
  E --> F["Child constructor"]
```

### Remember
- Callers that know only an interface are easy to test.
- `default` lets you add a method without breaking old classes.
- An abstract class's constructor runs through `super(...)`.
- A second `new Child()` doesn't run the static part again.
### Interview points
- When do you use an abstract class? → When subclasses share fields and steps.
- What if two interfaces share a default method? → Override it and call `A.super.hello()`.
- What do sealed interfaces give you? → A compile error when a `switch` misses a case.
### Common mistakes
- The parent constructor calls an overridden method while child fields are still `null`.
- Passing `this` to a listener or thread inside a constructor.
- Thinking an abstract class must have at least one abstract method.
::::

`CheckoutService` calls `StripeClient` directly in 14 places. With only Stripe around, nobody minds. Then the company signs with VNPay, and adding a second gateway means reopening all 14 to squeeze in an `if`. The checkout tests also call the real Stripe sandbox, which makes every CI run 6 minutes slower.

## Moving StripeClient behind a PaymentGateway interface

Read those 14 places again, and checkout needs just one thing: charge this order and tell me how it went. It doesn't need to know about Stripe or VNPay, HTTP or gRPC. Write exactly that need down as an interface:

```java
public interface PaymentGateway {                      // the contract: no state
    PaymentResult charge(String orderId, BigDecimal amount);
    default boolean supportsRefund() { return false; } // the API grows without breaking old classes
}

public sealed interface PaymentResult permits Success, Failure { }
// switch (result) { case Success s -> ...; case Failure f -> ...; }  // compiler checks every branch
```

`CheckoutService` takes a `PaymentGateway` through its constructor. Production passes a `StripeGateway`, tests pass a fake of a few lines, and those 6 minutes are gone. Adding VNPay means adding a class, with no change in checkout.

Two things in the code deserve a look. `supportsRefund` has a body thanks to `default`, so you can add it to an interface that many classes already implement without breaking any of them. And `PaymentResult` is `sealed`, meaning there are exactly two kinds of result. Add a third later, and any `switch` that doesn't handle it won't compile. To keep that benefit, leave the `default` branch out of the `switch`. `sealed` suits things with a fixed number of kinds, such as results or statuses. `PaymentGateway` shouldn't be `sealed`, because more gateways will be added.

## NullPointerException from an overridden method in the constructor

With the second class written, the two gateways turn out to have a lot in common: build a request, make an HTTP call, read the response. Moving the common part into a parent called `BasePaymentGateway` sounds sensible. That version goes to staging, and `VnpayGateway` throws a `NullPointerException` at startup, on a `private final` field that clearly has a value assigned.

The reason is the order in which an object is built. Java runs the parent's constructor first and only then assigns the child's fields. Here the parent's constructor calls a method that `VnpayGateway` overrides. Java picks the child's version as it always does, so that version runs while its field is still `null`.

The simplest way out is a constructor that only takes values and assigns them. If the child has something to compute, it does that first and passes it up with `super(value)`. Since Java 25, the child can also assign its own fields before calling `super()`:

```java
VnpayGateway(Path keyDir) {
    this.keyDir = keyDir;   // Java 25: allowed before super()
    super();
}
```

This rescues old code when you can't change the parent. In a parent class of your own, fixing the cause is still better. Compile with `-Xlint:this-escape` and `javac` warns about constructors of `public` classes that call an overridable method.

## When to use an abstract class

An abstract class can do two things an interface can't: it has fields for each object, and it has a constructor. In return, a class gets only one parent, while it can implement as many interfaces as it likes.

The gateways here all hold an `ApiClient` and all go through the same three steps, so a parent class makes sense. Written properly, it looks like this:

```java
public abstract class HttpGateway implements PaymentGateway {
    private final ApiClient api;
    protected HttpGateway(ApiClient api) { this.api = api; }   // no overridable calls here
    public final PaymentResult charge(String orderId, BigDecimal amount) {
        return parse(api.post(buildRequest(orderId, amount)));  // Template Method
    }
    protected abstract ApiRequest buildRequest(String orderId, BigDecimal amount);
    protected abstract PaymentResult parse(ApiResponse response);
}
```

`charge` is `final`, so no subclass can change the sequence; they only write `buildRequest` and `parse`. This is called the Template Method pattern. Checkout still knows only `PaymentGateway`. If a gateway with its own SDK comes along, it implements the interface directly and never touches the parent.

When all you share is a few functions, such as signing a request or formatting an amount, I don't build a parent class. Put them in a `RequestSigner` and pass it to the constructor; it is easier to test and nobody is tied to an inheritance tree. Also stop when a subclass has to override a method just to throw `UnsupportedOperationException`. The parent then declares something the child can't do. [SOLID with Java examples](https://steelreed.com/en/posts/solid-voi-vi-du-java/) goes further into this.

## Exercises

### Exercise 1: Find the initialization bug in `BaseNotifier`

An AI refactored the notification code into an abstract class. The PR says "refactor only, no behavior change". On staging, `EmailNotifier` throws a `NullPointerException` at startup. Find the bug, say which test would catch it, then fix it.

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
The `BaseNotifier` constructor calls `loadTemplate()` before `templateDir` is assigned. The JVM points right at it: `Cannot invoke "java.nio.file.Path.resolve(String)" because "this.templateDir" is null`. A test that contains only `new EmailNotifier()` is enough to fail.

The smallest fix is a factory `EmailNotifier.create(dir)` that reads the file first and passes the text up with `super(template)`. Better still, drop the parent class. A template is just data, so pass in a `TemplateLoader` and you are done.

"No behavior change" in the PR is wrong as well. Moving the file read into the parent's constructor changes the initialization order.
::::

### Exercise 2: Abstract class or interface for hotel employees

A hotel has receptionists and housekeepers, and only housekeepers are assigned rooms to clean. The AI offers two designs. (A) An abstract class `Employee` with `assign(Room)`, which `Receptionist` overrides with `throw new UnsupportedOperationException()`. (B) `Employee` implements the interface `Payable`, and only `Housekeeper` also implements `RoomAssignable`. Which one do you pick, and what would change your mind?

::::deep[Solution 2]
Pick B. In A, anyone holding an `Employee` can call `assign`, and only finds out it isn't allowed when the program has already thrown. In B, the function that assigns rooms takes a `RoomAssignable`, so passing a receptionist by mistake doesn't compile. Payroll only needs `Payable` and never asks what kind of employee it has.

I would change my mind if every employee were responsible for rooms, because then `assign` really is shared. If pay depends on the type of employment contract, extract a `SalaryPolicy` and pass it in instead of adding branches to the inheritance tree.
::::

## Useful phrases for interviews

- "I code against interfaces, so the implementation can be swapped or mocked in tests."
- "With a sealed hierarchy, the compiler forces every switch to handle all cases."
- "I never call an overridable method from a constructor, because the subclass fields aren't initialized yet."
- "I use an abstract class when subclasses share state and code, and an interface for a capability that unrelated classes can have."
- "A default method lets you evolve a published interface without breaking existing implementations."
- "Static before instance, parent before child, initializers before the constructor body: that's the initialization order."
- "An abstract class may have no abstract methods at all; sometimes it only exists to forbid direct instantiation."
- "When two interfaces bring the same default method, the class must override it and can delegate with `A.super.method()`."
