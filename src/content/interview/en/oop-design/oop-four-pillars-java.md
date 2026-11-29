---
title: "What are the four pillars of OOP, and does Java support multiple inheritance?"
level: junior
access: free
order: 140
subtopic: oop-basics
tags: [oop, inheritance, polymorphism]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [overloading-vs-overriding-dispatch, composition-over-inheritance, abstract-class-vs-interface]
---

## Short answer

The four pillars: **encapsulation** (hide state, expose only behavior), **abstraction** (expose "what", hide "how"), **inheritance** (subclasses reuse and extend a parent), **polymorphism** (the same call, behavior depending on the actual object). Java **doesn't allow multiple class inheritance** (one `extends`) to avoid the **diamond problem** with state, but **a class can implement many interfaces**.

## 1. What does each pillar look like in a backend?

| Pillar | Backend example |
|---|---|
| Encapsulation | `Account` keeps `balance` `private`, changed only through `withdraw(amount)` with a balance check |
| Abstraction | a `PaymentGateway` interface; the service doesn't know VNPay from Stripe |
| Inheritance | `AbstractAuditableEntity` holding `createdAt`, `updatedAt` |
| Polymorphism | a `List<Notifier>` of Email, SMS; call `notify()` on each |

## 2. What does real encapsulation mean?

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;   // encapsulated
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);         // the invariant always holds
    }
}
```

It's **not** "private fields + getters/setters for everything". Public setters for everything break invariants just like `public` fields; good encapsulation **exposes business behavior**.

## 3. Does Java have multiple inheritance?

- **Classes**: no, a single `extends`.
- **Interfaces**: many; since Java 8 `default` methods let you inherit several **behaviors**, but **no state**.
- **Clashing default methods**: the class must override and pick `A.super.m()`.

## 4. How many kinds of polymorphism are there?

| Criterion | Compile time | Runtime |
|---|---|---|
| Mechanism | **overloading**: same name, different parameters | **overriding** through inheritance/interfaces |
| Who decides | the compiler, by declared type | the JVM, by the actual object |
| Example | `fee(weight)` and `fee(weight, distance)` | `Notifier n = new SmsNotifier(); n.notify()` runs the SMS version |

When an interviewer says "polymorphism", they usually want the runtime kind.

## 5. What is `super` for?

- **`super(...)`**: calls the parent constructor. Before Java 25 it had to come first; since Java 25 statements that don't use `this` may precede it.
- **`super.method()`**: calls the parent's version, even if the subclass overrides it.

## Summary

- Encapsulation, abstraction, inheritance, polymorphism.
- Encapsulation = exposing behavior, not getters/setters for every field.
- Java: one parent class, many interfaces.
- Polymorphism through interfaces is what Spring uses most.

## Follow-up questions

- **How does encapsulation differ from abstraction?** Encapsulation is the hiding mechanism; abstraction is the design choice of what to expose.
- **How do you make the answer stand out?** Real project examples instead of `Animal`/`Dog`; mention "favor composition over inheritance".
- **Trap:** "Getters/setters for every field is encapsulation." That's just public fields taking the long way round.
