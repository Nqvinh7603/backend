---
title: "SOLID by problem: five ways to lower the cost of change, and when you don't need them"
description: "SOLID ordered by the problem each principle prevents: one change dragging in several groups (SRP by actor), adding a variant means editing running code (OCP, or sealed + switch), a new implementation silently breaking callers (Liskov, checked by contract tests), clients tied to methods they don't use (ISP), business rules tied to infrastructure (DIP vs DI); the cost of overdoing it and how to review designs an AI proposes."
date: 2026-11-19
area: oop-design
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [solid, srp, liskov-substitution, dependency-inversion, oop-design]
---

:::summary
```mermaid
flowchart LR
  CHG["A change request"] --> S["S: who asks? split by actor"]
  CHG --> O["O: new variant? add a class"]
  O --> L["L: new implementation keeps the contract"]
  CHG --> I["I: clients see only methods they use"]
  CHG --> D["D: business code owns the interface"]
```

- SOLID is five ways to lower the **cost of change**: each principle stops one kind of change from spreading.
- **S**: a class has one **actor** who asks it to change. **O**: a new variant is a new class.
- **L**: a subtype demands no more and promises no less; check it with a **contract test**.
- **I**: small interfaces per client role. **D**: business code owns the interface, infrastructure implements it.
- The common trap, and an AI habit: adding interfaces and factories before a second variant exists.

**Read on if:** you are about to review an AI refactor that adds six new interfaces.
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

## 1. The problem

Finance cuts the VIP discount from 10% to 8%. The PR edits `BookingReportService`, a class that computes money, formats CSV and sends mail. The author also reorders the columns, and the reconciliation job reads the wrong column for **2 days**.

## 2. Key idea

Code is hard to change when things that change for **different reasons** are tied together.

| Problem | Symptom | Principle |
| --- | --- | --- |
| One class serves several groups | `git log` mixes "fix discount" and "fix format" | **S**ingle Responsibility |
| Adding a variant edits running code | the same `switch` on type in many places | **O**pen/Closed |
| A new implementation silently breaks callers | callers need `instanceof` on a subtype | **L**iskov Substitution |
| Clients tied to methods they don't use | mocking ten methods to test one | **I**nterface Segregation |
| Business rules tied to infrastructure | testing a price rule needs a database | **D**ependency Inversion |

### 2.1 When to apply it, and when not?

| Principle | Use when | Don't use when |
| --- | --- | --- |
| S: split by actor | tickets for the class come from two or more groups | the parts always change together |
| O: extension point | a second variant exists, a third is coming | one variant only; for a closed set use sealed + `switch` |
| L: contract test | an interface has two or more implementations, fakes included | |
| I: role interfaces | different clients use different parts | the interface is already small, one client |
| D: interface on the business side | database, mail, HTTP, clock boundaries | pure logic inside one module |

**Rule of three**: extract an extension point at the third variant.

### 2.2 Where do Liskov and DIP get misread?

- **Liskov**: a subtype must not **strengthen preconditions** (reject input the parent accepts) or **weaken postconditions** (report success without doing it).
- **DIP is not DI**: DIP says where the interface lives and who imports whom. DI is just wiring.

## 3. In Java

S, O and D usually come together.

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

Other languages: Go puts small interfaces on the consumer side; Python uses `Protocol`.

::::deep[Polymorphism or sealed + `switch`?]
| Approach | Easy to add | Fits when |
| --- | --- | --- |
| Interface + many classes | new **types** | open set: payment gateways, price rules |
| Sealed interface + `switch` | new **operations** | closed set: `Success \| Declined \| Pending` |

With sealed types the compiler flags a `switch` missing a case, so you cannot forget a spot. That is not a dangerous "OCP violation".
::::

## 4. Working with AI

**Give the AI:** listing the actor behind each method from `git log`, and writing contract tests.

**Check in AI-written code:**

- [ ] Every new interface has at least two implementations, or is an infrastructure boundary.
- [ ] No factory, `Abstract…` or `I…` wrapping a single class.
- [ ] A typical change touches fewer files than before the split.
- [ ] No subtype throws `UnsupportedOperationException` or "fakes success".

## 5. Exercises

### Exercise 1: Two `RateLimiter` implementations from an AI

Contract `RateLimiter { boolean tryAcquire(String key); }`: each key gets at most `limit` `true` results; unknown keys are valid. The AI adds `AlwaysAllow` (always `true`, "for dev") and `RegisteredOnly` (throws on unregistered keys, "safer"). Which breaks Liskov, by which rule, and which test catches both?

::::deep[Solution to Exercise 1]
Both break it. `AlwaysAllow` **weakens the postcondition** (allows more than `limit`). `RegisteredOnly` **strengthens the precondition** (rejects unknown keys).

Catch both with a **contract test**: an abstract test class with `createLimiter(int limit)`, one subclass per implementation. The test calls `tryAcquire` 10 times with limit 3 and calls it with an unknown key. If dev needs "always allow", configure a large limit instead of writing an implementation that lies about the contract.
::::

### Exercise 2: Incident after adding a customer type

The team adds `STAFF` to the `CustomerType` enum and all tests pass. At 02:00 the report job fails with `IllegalStateException: no policy for STAFF`; 312 STAFF bookings already exist. Diagnose, say what to do in 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis**: a variant was added to the enum without a matching `DiscountPolicy` bean. No test had a STAFF booking, so tests stayed green.
- **15 minutes**: deploy a STAFF policy (or no discount for now, if finance agrees) and rerun yesterday's job.
- **Root fix**: check at startup that every `CustomerType.values()` has exactly one policy; add a parameterized test over all enum values. For a closed set, a `switch` expression without `default` lets the compiler catch a missing case.
::::

## Summary

- Each principle stops one kind of change from spreading.
- SRP is about actors, not "a class does one thing".
- Liskov: no stronger preconditions, no weaker postconditions; check with contract tests.
- DIP is the direction of dependencies, DI is wiring.
- Drop any interface with no second variant that isn't an infrastructure boundary.

Read more: [IoC and DI](/en/posts/ioc-va-dependency-injection).

## Useful phrases for interviews

- "For SRP I ask **who would request this change**; two different actors means two responsibilities."
- "I add an **extension point when the second variant shows up**, not before."
- "For a **closed set of variants**, a sealed interface with an exhaustive switch is my choice."
- "Liskov is about the **contract**: don't strengthen preconditions, don't weaken postconditions."
- "We run the **same contract test suite** against every implementation of the interface."
- "A method that **throws UnsupportedOperationException** usually means the interface is too fat."
- "The interface lives **next to the business code**; infrastructure implements it."
- "**DIP shapes the dependencies; DI just wires them.**"

---

Self-compiled notes from official documentation and hands-on practice.
