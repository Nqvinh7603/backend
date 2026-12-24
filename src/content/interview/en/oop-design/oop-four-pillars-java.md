---
title: "What are the four pillars of OOP, and does Java support multiple inheritance?"
level: junior
access: free
order: 120
subtopic: oop-basics
tags: [oop, inheritance, polymorphism]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [overloading-vs-overriding-dispatch, composition-over-inheritance, abstract-class-vs-interface]
quiz:
  question: "`Account` has a `private balance` field plus public `getBalance()` and `setBalance()`. Regarding encapsulation, which is right?"
  options:
    - "Good encapsulation, because the field is `private`"
    - "Good encapsulation, because all access goes through methods"
    - "Encapsulation only matters when the class has subclasses"
    - "Weak: anyone can set any balance; expose behavior like `deposit()`"
  answer: 3
  why: "Encapsulation means hiding state and exposing only behavior that keeps the rules, not a getter/setter per field. A public `setBalance` lets callers skip every check."
  wrong:
    - "`private` plus a public `setBalance()` lets anyone write the balance, barely different from a public field."
    - "Going through methods helps only if they enforce rules; `setBalance()` accepts any value, even a negative one."
    - "Encapsulation protects state from every outside caller, whether or not the class has subclasses."
---

## Short answer

The four pillars: **encapsulation**, **abstraction**, **inheritance**, **polymorphism**. Java lets a class **`extends` only one class** but **implement many interfaces**.

| Pillar | What it does | Java keyword |
|---|---|---|
| Encapsulation | hides state, exposes only behavior | `private` |
| Abstraction | shows "what", hides "how" | `interface`, `abstract` |
| Inheritance | reuses and extends a parent class | `extends`, `super` |
| Polymorphism | one call, behavior depends on the real object | override, `@Override` |

**3 points to say:**

1. Encapsulation exposes behaviour, not getters and setters.
2. One parent class, many interfaces.
3. Polymorphism through interfaces is what Spring uses most.

## 1. What does real encapsulation mean?

Like an ATM: you press "withdraw" and the machine checks your balance; you can't open the safe and help yourself.

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);   // the rule always holds
    }
}
```

A public `setBalance()` for everyone is no better than a `public` field.

## 2. What does each pillar look like in a backend?

- **Abstraction**: a `PaymentGateway` interface; the service doesn't know VNPay from Stripe.
- **Inheritance**: `AbstractAuditableEntity` holding shared `createdAt`, `updatedAt`.
- **Polymorphism**: a `List<Notifier>` of Email and SMS; calling `notify()` runs each one's own version.

## 3. Does Java have multiple inheritance?

- **Classes**: no, one `extends` only, to avoid two parents with clashing state (the diamond problem).
- **Interfaces**: implement many; `default` methods give inherited behaviour but no state.
- Clashing default methods: the class must override and pick with `A.super.m()`.

## Follow-up questions

- **How many kinds of polymorphism?** Overloading (the compiler picks) and overriding (the JVM picks at runtime); interviews usually mean the latter.
- **How do you answer to impress?** Real project examples instead of `Animal`/`Dog`.
- **Trap:** "Getters and setters for every field is encapsulation." That's just a public field by a detour.
