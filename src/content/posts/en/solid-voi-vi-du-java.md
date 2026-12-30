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

Finance asks for the VIP discount to go from 10% to 8%. The developer opens `BookingReportService`, a class that calculates the money, builds the CSV and sends the mail, and while there also reorders the columns. The discount is right, but the reconciliation job reads the CSV by column position, and it reads the wrong column for two days.

## SRP, Open/Closed and Dependency Inversion in a report class

**Each group of people who can ask for a change gets its own class, and the class that calls them only coordinates.**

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

| Principle | In the code | What you gain |
| --- | --- | --- |
| S (Single Responsibility) | Finance, operations and mail are separate | Changing the discount never opens `CsvFormatter` |
| O (Open/Closed) | `DiscountPolicy` | A staff type with 30% off is one new class, `RevenueCalculator` stays the same |
| D (Dependency Inversion) | `ReportSender` lives in the business package | Testing the calculation needs no SMTP |

When the set of variants is closed, like `Success`, `Declined`, `Pending`, I use a sealed interface with a `switch`. A new variant means editing old code, but the compiler points at every missing case.

Dependency Inversion decides which package imports which. Dependency Injection is how Spring hands objects over, see [IoC and DI](https://steelreed.com/en/posts/ioc-va-dependency-injection/).

## Liskov Substitution: a new implementation keeps the contract

**The compiler only checks signatures, so you need tests to be sure a new implementation keeps what the interface promises.**

A fake payment gateway that returns "success" without charging anything still compiles. The L (Liskov Substitution) forbids a new implementation to:

- Demand stricter input than the contract (the precondition), such as refusing input its parent accepts.
- Guarantee less about the result than the contract (the postcondition).

If callers need `instanceof` to handle one subclass separately, the contract is already broken. Write one set of tests for the interface and run every implementation through it, including fakes: a contract test.

## Interface Segregation: split interfaces by who uses them

**Code that only reads data should receive an interface with only the read methods.**

Two signs that an interface needs splitting, according to the I (Interface Segregation):

- You need one method, but a hand-written fake for your test has to implement all ten.
- A class throws `UnsupportedOperationException` from methods it can't support.

If the interface is small already and used in one place, there is no need to split it.

## When not to apply SOLID

**If the next change touches more files after a refactor than before it, the code has become harder to change.**

Ask an AI to "refactor to SOLID" and you can easily get six interfaces and a factory around a class that was fine. When reviewing, count the files the next discount change would touch.

| Case | What to do |
| --- | --- |
| An interface with one implementation | Remove it, except next to a database, mail, HTTP or the clock, where tests need a stand-in |
| You want an extension point | Wait for the third variant, or the second if the third is planned |
| Ten classes always edited together | Merge them |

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
