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

The four pillars are encapsulation, abstraction, inheritance and polymorphism. A class can `extends` only one class but implement many interfaces.

| Pillar | What it does | Java keyword |
|---|---|---|
| Encapsulation | hides state, exposes only behavior | `private` |
| Abstraction | shows "what", hides "how" | `interface`, `abstract` |
| Inheritance | reuses and extends a parent class | `extends`, `super` |
| Polymorphism | one call, behavior depends on the real object | override, `@Override` |

**3 points to say:**

1. Encapsulation exposes behavior and hides state.
2. One parent class, many interfaces.
3. Polymorphism through interfaces is what Spring uses most.

## 1. Encapsulation: keeping balance rules inside `Account`

Withdraw 500,000 from a balance of 300,000: `withdraw` checks the balance first, finds it short and throws, so the account stays as it was. Outside code has no other way to take money out.

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be positive");
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        balance = balance.subtract(amount);   // the rule always holds
    }
}
```

Now add a public `setBalance()`. Anyone can write any balance, even a negative one, and those two checks are worth nothing. To put money in, add a `deposit()` with checks of its own.

## 2. Abstraction, inheritance and polymorphism in Spring

The payment service knows only the `PaymentGateway` interface and doesn't care whether VNPay or Stripe is behind it: that is abstraction. Inheritance often shows up in entities, where the shared `createdAt` and `updatedAt` live in `AbstractAuditableEntity`.

For polymorphism, look at a `List<Notifier>`. The loop just calls `send(message)`; the Email version sends an email and the SMS version sends a text. A new channel needs no change to the loop.

## 3. Multiple inheritance and `default` method conflicts

Java won't let you `extends` two classes, which avoids having two parents with clashing state (the diamond problem). Interfaces hold no object state, so you can implement as many as you like.

If `A` and `B` both have `default void m()`, a class implementing both must override `m()` itself. To use the version from `A`, call `A.super.m()`.

## Follow-up questions

- **How many kinds of polymorphism?** Overloading (the compiler picks) and overriding (the JVM picks at runtime); interviews usually mean the latter.
- **How do you answer to impress?** Use examples from a real project instead of `Animal`/`Dog`.
- **Trap:** Generating a getter and setter for every field and calling it encapsulation loses points. Anyone can change the state, much as with a `public` field.
