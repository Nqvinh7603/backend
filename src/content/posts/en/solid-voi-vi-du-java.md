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
### What SOLID is for
SOLID is five ways to lower the **cost of change**: a typical business change touches fewer files, fewer people, fewer tests.

| Letter | One-line idea |
| --- | --- |
| S, O | One actor per class; new variant, new class |
| L | A subtype keeps its supertype's contract |
| I, D | Role interfaces; the business owns the interface |

### One actor, one reason to change
SRP isn't "few methods": a class serves **one actor**, a group of people who can ask it to change. The sample report mixes finance, operations and IT.

```mermaid
flowchart TD
  J["DailyReportJob: orchestrates"] --> R["RevenueCalculator: finance"]
  J --> C["CsvFormatter: operations"]
  J --> S["ReportSender: sends mail"]
```

### Add variants via an extension point
OCP: add a STAFF customer with 30% off as one new class implementing **`DiscountPolicy`**; `RevenueCalculator` doesn't change a line.

```java
interface DiscountPolicy {
  boolean supports(CustomerType type);
  BigDecimal apply(BigDecimal amount);
}
// Spring injects List<DiscountPolicy>
```

### A subtype's contract
LSP: whatever works with the supertype must work with every subtype. The compiler checks signatures only; the **behavioural contract** needs a contract test.

- Preconditions no stronger than the parent's
- Postconditions no weaker than the parent's
- Invariants preserved
- No new `RuntimeException` the client doesn't expect

### Small interfaces and dependency direction
ISP: a client only sees the methods it uses. DIP: an interface like `ReportSender` lives in the **business package**, infrastructure implements it; DI is just wiring.

| Concept | Answers the question |
| --- | --- |
| DIP | Where the interface lives, who imports whom |
| IoC | Who controls the flow |
| DI | How an object gets its dependencies |

### When SOLID hurts
Applied to imagined changes, it only adds classes and indirection. Measure by the **cost of change**, not by how many principles you "follow".

- A single-implementation interface is usually waste, except infrastructure boundaries
- Rule of three: extract the extension point at the third variant
- Ten classes always edited together are worse than one

### Remember
- S: split by actor, not by method count.
- O: for a closed set of variants, sealed + `switch` is fine.
- I: empty methods or `UnsupportedOperationException` signal a violation.
- D: the abstraction belongs to the business side.
### Interview points
- What is a responsibility in SRP? → An actor who can ask the class to change.
- How does DIP differ from DI? → DIP is dependency direction, DI is wiring.
- An LSP violation example? → Subtype throws on input the parent accepts.
### Common mistakes
- Adding interfaces and factories "for later" with only one implementation.
- A "business" interface returning Spring Data's `Page<BookingEntity>`.
- Splitting into microservices just because of SRP.
::::

Finance asks for the VIP discount to go from 10% to 8%. The developer opens `BookingReportService`, a class that calculates the money, builds the CSV and sends the mail. With the number changed and the file still open, they also reorder the columns to make it easier to read.

The discount is right. But the reconciliation job reads the CSV by column position, and it reads the wrong column for two days.

## Ask who wants the change

Run `git log` on that file and you'll see finance's "fix discount" commits mixed in with operations' "fix format". Two groups of people, two reasons, one class.

The S (Single Responsibility) is often taught as "a class does one thing", and people end up slicing down to single methods. An easier question is: who gets to ask for this class to change? Each group gets a class, and the class that calls them only coordinates.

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

A PR that changes the discount now has no reason to open `CsvFormatter`. And the same code already contains two more letters.

The O (Open/Closed) is in `DiscountPolicy`. A staff customer type with 30% off is one new class, and `RevenueCalculator`, which works, is left alone. If the set of variants is closed, say a payment result that is only ever `Success`, `Declined` or `Pending`, I go the other way and use a sealed interface with a `switch`. Add a fourth and the compiler points at every place that lacks a case. You do edit old code, but you can't miss a spot.

The D (Dependency Inversion) is in where `ReportSender` lives. The interface is in the business package and the mail code outside implements it, so testing the calculation needs no SMTP. It's about who imports whom, while Dependency Injection is how Spring hands objects over. Those are two different things, see [IoC and DI](https://steelreed.com/en/posts/ioc-va-dependency-injection/).

## A new implementation keeps the old promise

Once there is an interface, someone will write a second implementation, and the compiler only checks signatures. A fake payment gateway that returns "success" without charging anything compiles without complaint. So does a subclass that refuses input its parent accepts.

The L (Liskov Substitution) forbids both: don't demand more, don't promise less. When callers start using `instanceof` to work around one subclass, the promise is already broken. The way to keep it is to write one set of tests for the interface and run every implementation through it, including the fake you use in tests. That set is called a contract test.

## Mocking ten methods to test one

You need exactly one method, the interface has ten, so you mock all ten. Or a class throws `UnsupportedOperationException` from the methods it can't support. The I (Interface Segregation) says to split interfaces by who uses them: code that only reads gets an interface with only the reading part. If the interface is small already and used in one place, leave it.

## When to stop

Ask an AI to "refactor to SOLID" and you can easily get back six interfaces and a factory wrapped around a class that was fine. When reviewing, I ask: if finance changes the discount again next week, how many files does it touch? If it's more than before, the refactor made things worse.

An interface with a single implementation can usually go. The exception is where you meet a database, mail, HTTP or the clock, because tests need a stand-in there. For an extension point, wait for the third variant, or the second if the third is already planned. And if ten classes always have to be edited together, life is easier with them merged.

## Exercises

### Exercise 1: Two `RateLimiter` implementations from an AI

The contract of `RateLimiter { boolean tryAcquire(String key); }`: each key gets at most `limit` results of `true`, and unknown keys are valid. The AI adds `AlwaysAllow` (always `true`, "for dev") and `RegisteredOnly` (throws on keys that aren't registered, "safer"). Which one breaks Liskov, where, and what test would catch it?

::::deep[Solution to Exercise 1]
Both. `AlwaysAllow` promises less: it lets more than `limit` through, which weakens the postcondition. `RegisteredOnly` demands more: it refuses unknown keys, which strengthens the precondition.

Write an abstract test class with a method `createLimiter(int limit)`, and one subclass per implementation. The test calls `tryAcquire` 10 times with a limit of 3, then calls it with an unknown key. If the dev environment needs "always allow", configure a very large limit and don't write an implementation that lies about itself.
::::

### Exercise 2: Incident after adding a customer type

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
