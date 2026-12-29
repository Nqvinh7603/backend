---
title: "SOLID by problem: five ways to lower the cost of change, and when you don't need them"
description: "Finance cuts the VIP discount from 10% to 8%, and the reconciliation job reads the wrong column for two days. Starting from that report class we go through the five SOLID principles, each one stopping a kind of change from spreading, and see when applying them only makes more work."
date: 2026-11-19
area: oop-design
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [solid, srp, liskov-substitution, dependency-inversion, oop-design]
---

:::summary
SOLID is five ways to keep a change from spreading to places it has nothing to do with. Split classes by who asks for them to change, add variants as new classes, and let the business side own the interface. Until there is a second variant, hold off on the interface.
:::

::::sheet
### The purpose of the five SOLID principles
SOLID is five principles that keep a business change from spreading to unrelated code, so each change touches fewer files and tests.

| Letter | Main idea |
| --- | --- |
| S, O | Each class serves one actor; a new variant is a new class |
| L | A subtype keeps its supertype's contract |
| I, D | Split interfaces by caller; the business owns the interface |

### Single Responsibility: each class serves one actor
An **actor** is a group of people who can ask a class to change. The report class calculates money for finance and builds the CSV for operations, so it needs splitting.

```mermaid
flowchart TD
  J["DailyReportJob: orchestrates"] --> R["RevenueCalculator: finance"]
  J --> C["CsvFormatter: operations"]
  J --> S["ReportSender: sends mail"]
```

### Open/Closed: add a variant as a new class
To add a STAFF customer type with 30% off, you write one new class that implements `DiscountPolicy`, and `RevenueCalculator` stays unchanged.

```java
interface DiscountPolicy {
  boolean supports(CustomerType type);
  BigDecimal apply(BigDecimal amount);
}
// Spring injects List<DiscountPolicy>
```

### Liskov Substitution: a subtype keeps its parent's contract
Code that works with the parent type must work with every subtype. The compiler checks only method signatures, so behaviour needs a **contract test**.

- A subtype doesn't demand stricter input than its parent.
- A subtype doesn't guarantee less than its parent.
- What is always true for the parent stays true.
- A subtype doesn't throw exceptions callers don't expect.

### Interface Segregation and Dependency Inversion
Interface Segregation says a caller should see only the methods it uses. Dependency Inversion puts an interface like `ReportSender` in the business package, and infrastructure implements it.

| Concept | Answers the question |
| --- | --- |
| DIP | Where the interface lives, who imports whom |
| IoC | Who controls the flow |
| DI | How an object gets its dependencies |

### When not to apply SOLID
Applying SOLID to changes that may never happen only adds classes. Count how many files the next change will touch.

- An interface with one implementation is usually unnecessary, except next to infrastructure.
- Wait for the third variant before adding an extension point.
- Ten classes that are always edited together should be merged.

### Remember
- S: split classes by who asks for the change.
- O: for a closed set of variants, use a sealed interface with `switch`.
- I: a method that throws `UnsupportedOperationException` signals a violation.
- D: the interface belongs in the business package.
### Interview points
- What is a responsibility in SRP? → An actor who can ask the class to change.
- How does DIP differ from DI? → DIP decides which package imports which; DI is how an object gets its dependencies.
- What is an example of an LSP violation? → A subtype throws on input its parent accepts.
### Common mistakes
- Adding interfaces and factories "for later" with only one implementation.
- Letting a business interface return Spring Data's `Page<BookingEntity>`.
- Splitting into microservices only to follow SRP.
::::

Finance asks for the VIP discount to go from 10% to 8%. The developer opens `BookingReportService`, a class that calculates the money, builds the CSV and sends the mail. With the number changed and the file still open, they also reorder the columns to make it easier to read.

The discount is right. But the reconciliation job reads the CSV by column position, and it reads the wrong column for two days.

## SRP, Open/Closed and Dependency Inversion in a report class

Run `git log` on that file and you'll see finance's "fix discount" commits mixed in with operations' "fix format". Two groups of people, two reasons, one class.

The S (Single Responsibility) is often taught as "a class does one thing", so people end up splitting classes down to single methods. An easier question is: who gets to ask for this class to change? Each group gets a class, and the class that calls them only coordinates.

```java
// O: a new customer type = a new class, RevenueCalculator unchanged
interface DiscountPolicy {
    boolean supports(CustomerType type);
    BigDecimal apply(BigDecimal amount);
}

// D: package booking.domain owns the interface; booking.infra.mail implements it
public interface ReportSender { void send(String to, String body); }

// S: one actor per class; the job only coordinates
final class DailyReportJob {
    private final RevenueCalculator calculator; // finance
    private final CsvFormatter formatter;       // operations
    private final ReportSender sender;          // infrastructure
    void run(List<Booking> bookings) {
        sender.send("finance@hotel.vn", formatter.format(calculator.net(bookings)));
    }
}
// VIP 2,000,000 -> 1,800,000; tests need no SMTP
```

A PR that changes the discount now has no reason to open `CsvFormatter`. The same code also applies two more principles, O and D.

The O (Open/Closed) is in `DiscountPolicy`. A staff customer type with 30% off is one new class, and `RevenueCalculator`, which works, is left alone. If the set of variants is closed, say a payment result that is only ever `Success`, `Declined` or `Pending`, I use a sealed interface with a `switch`. Add a fourth and the compiler points at every place that lacks a case. You do edit old code, but the compiler won't let you miss a place.

The D (Dependency Inversion) is in where `ReportSender` lives. The interface is in the business package and the mail code outside implements it, so testing the calculation needs no SMTP. This principle decides which package imports which, while Dependency Injection is how Spring hands objects over. Those are two different things, see [IoC and DI](https://steelreed.com/en/posts/ioc-va-dependency-injection/).

## Liskov Substitution: a new implementation keeps the contract

Once there is an interface, someone will write a second implementation, and the compiler only checks signatures. A fake payment gateway that returns "success" without charging anything compiles without complaint. So does a subclass that refuses input its parent accepts.

The L (Liskov Substitution) forbids both. Compared with the interface's contract, a new implementation must not demand stricter input (the precondition) or guarantee less about the result (the postcondition). When callers need `instanceof` to handle one subclass separately, the contract is already broken. To catch this early, write one set of tests for the interface and run every implementation through it, including the fake you use in tests. That set is called a contract test.

## Interface Segregation: split interfaces by who uses them

You need exactly one method but the interface has ten, so a hand-written fake for your test has to implement all ten. Or a class throws `UnsupportedOperationException` from the methods it can't support. The I (Interface Segregation) says to split interfaces by who uses them: code that only reads gets an interface with only the read methods. If the interface is small already and used in one place, there is no need to split it.

## When not to apply SOLID

Ask an AI to "refactor to SOLID" and you can easily get back six interfaces and a factory wrapped around a class that was fine. When reviewing, I ask: if finance changes the discount again next week, how many files does it touch? If it's more than before, the refactor made the code harder to change.

An interface with a single implementation can usually go. The exception is where you meet a database, mail, HTTP or the clock, because tests need a stand-in there. For an extension point, wait for the third variant, or the second if the third is already planned. And if ten classes always have to be edited together, they are easier to maintain merged into one.

## Exercises

### Exercise 1: Find the Liskov violations in two `RateLimiter` classes

The contract of `RateLimiter { boolean tryAcquire(String key); }`: each key gets at most `limit` results of `true`, and unknown keys are valid. The AI adds `AlwaysAllow` (always `true`, "for dev") and `RegisteredOnly` (throws on keys that aren't registered, "safer"). Which one breaks Liskov, where, and what test would catch it?

::::deep[Solution to Exercise 1]
Both do. `AlwaysAllow` lets more than `limit` through, which weakens the postcondition. `RegisteredOnly` refuses unknown keys, which strengthens the precondition.

Write an abstract test class with a method `createLimiter(int limit)`, and one subclass per implementation. The test calls `tryAcquire` 10 times with a limit of 3, then calls it with an unknown key. If the dev environment needs "always allow", configure a very large limit and don't write an implementation that breaks the contract.
::::

### Exercise 2: Missing `DiscountPolicy` after adding `STAFF` to the enum

The team adds `STAFF` to the `CustomerType` enum and every test is green. At 02:00 the report job dies with `IllegalStateException: no policy for STAFF`, and by then there are 312 STAFF bookings. What happened, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
The enum gained a value but no `DiscountPolicy` bean accepts it. No test had a STAFF booking, so everything stayed green.

In the first 15 minutes, deploy a policy for STAFF, or give no discount for now if finance agrees, then rerun yesterday's job.

The real fix: at startup, check that each value in `CustomerType.values()` has exactly one policy, and add a test that runs through every value of the enum. If the set of customer types is closed, use a `switch` expression without `default` and the compiler will catch the gap.
::::

## Useful phrases for interviews

- "For SRP I ask who would request this change; two different actors means two responsibilities."
- "I add an extension point when the second variant shows up, not before."
- "For a closed set of variants, a sealed interface with an exhaustive switch is my choice."
- "Liskov is about the contract: don't strengthen preconditions, don't weaken postconditions."
- "We run the same contract test suite against every implementation of the interface."
- "A method that throws UnsupportedOperationException usually means the interface is too fat."
- "The interface lives next to the business code; infrastructure implements it."
- "DIP shapes the dependencies; DI just wires them."
