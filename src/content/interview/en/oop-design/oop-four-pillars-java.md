---
title: "What are the four pillars of OOP, and does Java support multiple inheritance?"
level: junior
access: free
order: 40
tags: [oop, inheritance, polymorphism]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [overloading-vs-overriding-dispatch, composition-over-inheritance, abstract-class-vs-interface]
---

## Short answer

The four pillars: encapsulation (hide state, expose behavior), abstraction (expose "what", hide "how"), inheritance (a subclass reuses and extends a parent), and polymorphism (the same call behaves according to the actual object). Java has no multiple inheritance of classes (one `extends`) to avoid the diamond problem with state, but a class can implement many interfaces. `super` calls the parent's constructor or methods.

## Deep dive

| Pillar | Backend example |
|---|---|
| Encapsulation | `Account` keeps `balance` `private`, changed only via `withdraw(amount)` which checks funds |
| Abstraction | A `PaymentGateway` interface; the service doesn't know VNPay from Stripe |
| Inheritance | `AbstractAuditableEntity` holding `createdAt`, `updatedAt` |
| Polymorphism | A `List<Notifier>` of Email and SMS; call `notify()` on each |

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;   // encapsulation
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);         // invariant always holds
    }
}
```

Encapsulation is not "private fields plus a getter/setter for each". Public setters for everything break invariants just like public fields; good encapsulation exposes business behavior.

On multiple inheritance: since Java 8 interfaces have `default` methods, so you can inherit multiple **behaviors**, but no state. If two interfaces define the same default method, the class must override it and pick one with `A.super.m()`.

`super`: `super(...)` calls the parent constructor (before Java 25 it must be the first statement; since Java 25, statements that don't use `this` may precede it); `super.method()` calls the parent's version even when the subclass overrides it.

## Tips & follow-ups

- Use a real project example instead of `Animal`/`Dog` — it scores far better.
- Common follow-up: "Encapsulation vs abstraction?" Encapsulation is the hiding mechanism; abstraction is the design choice of what to expose.
- Senior angle: mention "favor composition over inheritance" and that polymorphism through interfaces is what Spring uses everywhere.
- **Common misconception:** "Getters/setters for every field is encapsulation." That is just a public field with extra steps.
