---
title: "SOLID by problem: five ways to lower the cost of change, and when you don't need them"
description: "SOLID ordered by the problem each principle prevents: one change dragging in several groups (SRP by actor), adding a variant means editing running code (OCP, or sealed + switch), a new implementation silently breaking callers (Liskov, checked by contract tests), clients tied to methods they don't use (ISP), business rules tied to infrastructure (DIP vs DI); the cost of overdoing it and how to review designs an AI proposes."
date: 2026-11-19
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [solid, srp, liskov-substitution, dependency-inversion, oop-design]
---

:::summary
```mermaid
flowchart LR
  CHG["Change request"] --> S["S: who asked? split by actor"]
  CHG --> O["O: new variant? add a class via an extension point"]
  O --> L["L: the new implementation keeps the contract"]
  L --> CT["Contract test for every implementation"]
  CHG --> I["I: clients see only the methods they use"]
  CHG --> D["D: business owns the interface, infrastructure implements it"]
  D --> DI["DI/Spring: wiring at the composition root"]
```

- SOLID is five ways to lower the **cost of change**: each principle stops one kind of change from spreading.
- **S**: a class has one **actor** who asks it to change. **O**: a new variant is a new class; for a closed set, sealed + `switch`.
- **L**: a subtype demands no more, promises no less, keeps invariants; the compiler doesn't check it, contract tests do.
- **I**: small interfaces per client role. **D**: the business owns the interface, infrastructure implements it; DI is just wiring.
- Trap #1, and an AI habit: adding interfaces and factories before a second variant exists.

**Read on if:** you're about to answer "explain SOLID" in an interview, or to review an AI refactor that adds six new interfaces.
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

## 1. The real problem

Finance cuts the VIP discount from 10% to 8%. The PR edits `BookingReportService`, which prices bookings, formats the CSV and sends mail over SMTP; the tests need a fake SMTP server. The author also reorders the columns, and accounting's reconciliation job reads the wrong column for 2 days.

## 2. Why code gets hard to change

**Key idea:** code is hard to change when things that change for different reasons are tied together; every change then touches many places, people and tests.

```mermaid
flowchart LR
  F["Finance:<br/>pricing rules"] --> B["BookingReportService"]
  V["Operations:<br/>report format"] --> B
  T["IT:<br/>mail provider"] --> B
  B --> X["One change:<br/>three groups review,<br/>tests need SMTP"]
```

Five common ways things get tied together, and the principle that prevents each:

| Problem | Symptom | Principle |
| --- | --- | --- |
| One class serves several groups | `git log` interleaves "fix discount" and "fix format" | **S**ingle Responsibility |
| Adding a variant edits running code | a `switch` on type repeated in many places | **O**pen/Closed |
| A new implementation silently breaks callers | callers `instanceof` one subtype | **L**iskov Substitution |
| Clients depend on methods they don't use | mocking ten methods to test one | **I**nterface Segregation |
| Business rules depend on infrastructure | testing a pricing rule needs a database | **D**ependency Inversion |

A Go service, a Node module or a microservice hits exactly these five problems.

## 3. Mental model

**Key idea:** apply a principle when the change it prevents **has happened or is very likely**; measure by cost of change, not by how many principles you "follow".

| Principle | Use when | Don't use when |
| --- | --- | --- |
| S: split by actor | tickets for the class come from two or more groups | the parts always change together (splitting means ten files per change) |
| O: extension point | a second variant exists, a third is coming | there's only one variant; for a closed set use sealed + `switch` |
| L: contract test | an interface has two or more implementations, especially a test fake | |
| I: role interfaces | different clients use different parts | the interface is already small, one client |
| D: interface on the business side | infrastructure boundaries: database, mail, HTTP, clock | pure logic inside one module |

Rule of three: extract the extension point at the third variant. Don't split a microservice just because of SRP.

## 4. In Java

**Key idea:** S, O and D usually travel together: split by actor, plug variants in through an interface, keep infrastructure interfaces in the business package.

```java
// O: a new customer type = a new class; RevenueCalculator doesn't change
interface DiscountPolicy {
    boolean supports(CustomerType type);
    BigDecimal apply(BigDecimal amount);
}

// D: package booking.domain owns the interface; booking.infra.mail implements it
public interface ReportSender { void send(String to, String body); }

// S: one actor per class; the job only orchestrates
final class DailyReportJob {
    private final RevenueCalculator calc;   // finance
    private final CsvFormatter fmt;         // operations
    private final ReportSender sender;      // infrastructure
    // the constructor takes all three (Spring injects them, or you new them in main)
    void run(List<Booking> bookings) { sender.send("finance@hotel.vn", fmt.format(bookings, calc)); }
}
```

Other languages: Go puts small interfaces on the consuming side (the spirit of I and D); C# and TypeScript use interfaces like Java; Python uses `Protocol`. The code in this post ran on JDK 21 and JDK 25.

::::deep[S: one actor, one reason to change, and how to measure it]
A class serves **one actor**, one group of people who can ask it to change; two groups means two responsibilities.

```java
// Three actors in one class: finance (pricing), operations (report format), IT (sending mail)
public class BookingReportService {
    public void sendDailyReport(List<Booking> bookings) {
        StringBuilder csv = new StringBuilder("code,type,net\n");
        for (Booking b : bookings) {
            BigDecimal net = switch (b.type()) {                  // finance changes discounts: edit here
                case REGULAR -> b.amount();
                case VIP -> b.amount().multiply(new BigDecimal("0.90"));
                case CORPORATE -> b.amount().multiply(new BigDecimal("0.85"));
            };
            csv.append(b.code()).append(',').append(b.type()).append(',').append(net).append('\n');  // operations changes columns: edit here
        }
        new SmtpClient("smtp.hotel.vn", 587).send("finance@hotel.vn", csv.toString());              // new mail provider: edit here
    }
}
```

| Measuring a violation (in code review) | Sign |
| --- | --- |
| **The name** | `Manager`, `Helper`, `Util`, or needs an "And" (`CalculateAndSend`) |
| **Who asks** | Recent tickets come from several groups |
| **Change together** | The file's `git log` interleaves "fix format" and "fix discount" commits |
| **Tests** | Testing pricing means faking SMTP |

Split by actor: `RevenueCalculator` (finance), `CsvFormatter` (operations), `ReportSender` (sending infrastructure), `DailyReportJob` only orchestrates. The full solution is Exercise 2.

:::pitfall[SRP doesn't mean "the smaller the better"]{level=mid}
Splitting a cohesive 200-line class into ten 20-line classes that always change together makes things **worse**: a change touches ten files instead of one. Group what changes together, separate what changes for different reasons.
:::

- SRP doesn't say "a class does one thing" or "has few methods".
- SRP and cohesion are two sides of one coin. A class with 20 methods still follows SRP if all 20 serve one actor (say, a `Money` value object with all its arithmetic).
- Measuring "change together": do groups of methods ever change independently?
- Naming and function splitting are in [clean code](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
::::

::::deep[O: an extension point, or a `switch` over a sealed type]
"Add a variant" (customer type, payment gateway, notification channel) means adding a class through an extension point, not reopening a class that runs fine.

```java
interface DiscountPolicy {
    boolean supports(CustomerType type);
    BigDecimal apply(BigDecimal amount);
}

final class RevenueCalculator {
    private final List<DiscountPolicy> policies;           // Spring injects every DiscountPolicy bean
    RevenueCalculator(List<DiscountPolicy> policies) { this.policies = List.copyOf(policies); }

    BigDecimal net(Booking b) {
        return policies.stream().filter(p -> p.supports(b.type())).findFirst()
                .orElseThrow(() -> new IllegalStateException("no policy for " + b.type()))
                .apply(b.amount());
    }
}
// A STAFF customer with 30% off: add one class implementing DiscountPolicy; RevenueCalculator doesn't change.
```

Signs of a violation: `switch`/`if-else` on a type repeated in many places, scattered `instanceof`, every feature editing the same central class.

:::tradeoff[Polymorphism or a `switch` over a sealed type]{level=senior}
| Approach | Easy to add | Fits |
| --- | --- | --- |
| **Interface + many classes** (classic OCP) | A new **type** (add a class) | Open sets: payment gateways, plugins, pricing rules |
| **Sealed interface + pattern `switch`** | A new **operation** (one more method with a `switch`) | Closed, stable sets: payment results, order states |

Closed-set example: `Success | Declined | Pending`. The compiler forces exhaustive `switch`es, so sealed + `switch` is no longer a dangerous "OCP violation": you can't forget a spot.
:::

- The two approaches make different axes easy, the expression problem. With interfaces, adding a new **operation** is hard (edit every class); with sealed types, adding a type makes the compiler point at every `switch` that doesn't handle it.
- An extension point can be an interface, strategy or plugin. A class that runs fine is one that's tested.
- A full refactoring with Strategy is in [design patterns through refactoring](/en/posts/design-pattern-qua-refactor), with a handler registry in [Adapter and Factory](/en/posts/adapter-va-factory-pattern); sealed types in [sealed types and pattern matching](/en/posts/java-17-21-record-sealed-pattern-matching).
::::

::::deep[L: a subtype keeps its supertype's contract]
Anything that works with the supertype must work with every subtype, per the **behavioural contract**; the compiler only checks signatures.

| Rule (Design by Contract) | Violation example |
| --- | --- |
| **Preconditions may not be strengthened** | Parent accepts any key; child throws for "unregistered" keys |
| **Postconditions may not be weakened** | Parent promises "`true` means the money was taken"; child returns `true` without charging |
| **Invariants are preserved** | Balance never negative, list kept sorted |
| **No new exceptions clients don't expect** | Java blocks new checked exceptions, not a `RuntimeException` |

```java
interface PaymentGateway {
    /** Returning Charged means the bank really took the money. */
    ChargeResult charge(String orderId, Money amount);
}

// Weakened postcondition: "handy for testing" until it leaks into staging or production
class AlwaysSuccessGateway implements PaymentGateway {
    public ChargeResult charge(String orderId, Money amount) { return new Charged("fake-" + orderId); }
}
```

:::pitfall[Signs that Liskov is being violated]{level=mid}
- A client has to `instanceof` to treat one subtype specially ("if it's a `PremiumAccount` then...").
- A subtype overrides with an empty body, `return null`, or `throw new UnsupportedOperationException()`.
- Tests written for the parent fail against the child.

Fixes: split the interface (ISP), use composition instead of inheritance, or treat them as two types with no parent-child relationship.
:::

- Only tests and reviews check contracts.
- The classic `Square extends Rectangle` (setters breaking the rectangle's invariant) is in [inheritance and polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh).
- **Read-only collections**: `List.of(...)` is a `List` but `add` throws `UnsupportedOperationException`. The JDK chose this on purpose (an "optional operation", documented in `List`'s Javadoc) to keep the number of interfaces small; the price is that a client holding a `List` can't know whether `add` works. Don't copy it in your own APIs: accept `Collection<? extends T>` for reading, return a copy when the client needs to modify.
- A subtype changes meaning: a "stack" whose `pop()` takes the first element (FIFO), a `divide` that returns 0 for division by zero instead of failing like the parent.
- Splitting the interface means the subtype doesn't take on a contract it can't keep.
::::

::::deep[I: interfaces per client role, Spring Data included]
Don't make clients depend on methods they don't use; split a fat interface into role interfaces, and a class can still implement several roles.

```java
// A "fat" interface: the receptionist carries room assignment, the accountant carries check-in
interface HotelStaffOperations { void checkIn(Booking b); void assignRoom(Booking b, Room r); void issueInvoice(Booking b); }

// By role
interface CheckInDesk   { void checkIn(Booking b); }
interface RoomAssigner  { void assignRoom(Booking b, Room r); }
interface Invoicing     { void issueInvoice(Booking b); }

class FrontDeskService implements CheckInDesk, RoomAssigner { ... }   // implements exactly the roles it has
```

Clients and tests see only what they need: mock one method instead of ten.

- Changing one method doesn't force recompiling clients that don't use it.
- A repository extending `JpaRepository` gets 30+ methods, `deleteAll` included; extend `Repository<T, ID>` and declare only the methods you need, and a read-only service has no way to call `delete` by mistake.
- The ISP example with hotel staff and `RoomAssignable` is in [abstract classes and interfaces](/en/posts/abstract-class-va-interface).
::::

::::deep[D: the business owns the abstraction; DIP, IoC and DI differ]
Business rules and infrastructure both depend on an abstraction **defined by the business side**, living in the business package.

```java
// package booking.domain: the business says what it needs, in its own language
public interface ReportSender { void send(String to, String body); }

// package booking.infra.mail: infrastructure depends on the domain, not the other way round
public class SmtpReportSender implements ReportSender { ... }
```

| Concept | Answers |
| --- | --- |
| Dependency Inversion (DIP) | Where the interface lives, who `import`s whom |
| Inversion of Control (IoC) | Who drives the flow |
| Dependency Injection (DI) | How an object gets its dependencies |

DI without DIP: Spring injects a concrete `JpaBookingRepository`, or the "business" interface returns `Page<BookingEntity>`, so the business still depends on infrastructure.

- High-level modules (business rules) don't depend on low-level modules (database, mail, HTTP clients). The "inversion" is that the source-code dependency points against the run-time call direction.
- DIP is a design principle; IoC is a broader principle (the framework calls your code); DI is a technique: dependencies are passed in from outside (constructor). `Page<BookingEntity>` is a Spring Data type.
- DIP without a container: `new` the adapter in `main` and pass it in.
- More in [IoC and DI](/en/posts/ioc-va-dependency-injection); DIP across a whole codebase becomes hexagonal/clean architecture in [codebase architecture](/en/posts/kien-truc-layered-hexagonal-clean).
::::

::::deep[When SOLID hurts: system level, KISS and YAGNI]
SOLID lowers the cost of changes that are **known or very likely**; applied to imaginary changes it only adds classes and indirection.

- **An interface with exactly one implementation** is usually unnecessary, except at infrastructure boundaries (repositories, gateways).
- **Rule of three**: consider an extension point at the second variant, extract it at the third.
- **Measure by cost of change**: files touched, tests broken, people reviewing for a typical change.

:::tradeoff[SOLID at class level and at system level]{level=senior}
| Class | System |
| --- | --- |
| SRP | One service per bounded context, owned by one team |
| OCP | API versioning and events: new consumers don't require changing producers |
| LSP | Backward compatibility: no new mandatory fields, no dropping promised ones |
| ISP | Client-specific APIs (BFF) |
| DIP | Ports and adapters |

The cost at system level is much higher (network, operations): don't split a microservice just because of SRP.
:::

- An interface with one implementation "for future extension"; infrastructure boundaries fit DIP because business logic can be tested without real infrastructure.
- Rule of three: by the third variant you know what actually varies. Measure by cost of change, not by how many principles you "follow".
- KISS and YAGNI (don't build what isn't needed yet) balance SOLID; see the complexity section of [clean code](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
- The bar for "worth it" at system level is higher too. See [microservice boundaries](/en/posts/microservices-ranh-gioi-service).
- Picture SOLID as a good kitchen. One job per cook (S); a new dish means a new recipe, not a rebuilt kitchen (O); the next shift cooks what the menu promises (L). The dishwasher doesn't learn knife skills (I); standard sockets let any brand of rice cooker plug in (D).
::::

## 5. Working with AI

**Key idea:** AIs know SOLID by heart and tend to apply all five at once; your job is to ask "which change has actually happened" before accepting another interface.

**Delegate to AI:** reading `git log` and tickets to list the actor behind each method; writing contract tests for every implementation; finding type `switch`es repeated in many places.

**Check yourself in AI-written code:**

- [ ] Every new interface has at least two implementations, or is an infrastructure boundary (database, mail, HTTP, clock).
- [ ] No factory, `Abstract…` or `I…` that wraps a single class.
- [ ] The split classes don't always change together: a typical change touches fewer files than before.
- [ ] No subtype throws `UnsupportedOperationException` or returns a "fake success".
- [ ] Business interfaces don't return infrastructure types (`Page<BookingEntity>`, `ResultSet`, SDK DTOs).
- [ ] Interfaces with several implementations, fakes included, have a contract test.

**Sample prompt:**

```text
Refactor BookingReportService below. Three changes happened in the last 6 months: a discount change,
a new CSV column, a new mail provider. Create interfaces only where there is a real variant or an
infrastructure boundary; for each interface, name the second implementation. After the split, tell me
which files each of those three changes would touch. Don't create factories.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement: review AI implementations against the contract, pick just enough splitting, read an incident caused by an extension point.

### Exercise 1: Review two `RateLimiter` implementations an AI wrote

The contract `RateLimiter { boolean tryAcquire(String key); }`: each key gets at most `limit` `true` results; a never-seen key is valid (no exception). The AI adds `AlwaysAllow` (always `true`, "for the dev environment") and `RegisteredOnly` (throws for unregistered keys, "safer"). Which violates Liskov, under which rule, and what single test suite catches both?

::::deep[Solution to Exercise 1: a contract test that runs for every implementation]
`AlwaysAllow` **weakens the postcondition** (grants beyond `limit`); `RegisteredOnly` **strengthens the precondition** (rejects unknown keys). One contract check that runs against every implementation catches both:

```java
import java.util.*;
import java.util.function.*;

public class Contract {
    /** Contract: each key at most `limit` true results (postcondition); unknown keys are valid (precondition). */
    interface RateLimiter { boolean tryAcquire(String key); }

    static final class FixedWindow implements RateLimiter {
        private final int limit; private final Map<String, Integer> used = new HashMap<>();
        FixedWindow(int limit) { this.limit = limit; }
        public boolean tryAcquire(String key) { return used.merge(key, 1, Integer::sum) <= limit; }
    }

    static final class AlwaysAllow implements RateLimiter {          // weakens the postcondition
        public boolean tryAcquire(String key) { return true; }
    }

    static final class RegisteredOnly implements RateLimiter {       // strengthens the precondition
        private final RateLimiter inner; private final Set<String> known;
        RegisteredOnly(RateLimiter inner, Set<String> known) { this.inner = inner; this.known = known; }
        public boolean tryAcquire(String key) {
            if (!known.contains(key)) throw new IllegalArgumentException("unknown key " + key);
            return inner.tryAcquire(key);
        }
    }

    /** One check, run for EVERY implementation: that's how LSP becomes something CI can verify. */
    static List<String> verify(IntFunction<RateLimiter> factory) {
        List<String> broken = new ArrayList<>();
        int limit = 3;
        RateLimiter rl = factory.apply(limit);
        int granted = 0;
        try {
            for (int i = 0; i < 10; i++) if (rl.tryAcquire("user-1")) granted++;
        } catch (RuntimeException e) {
            broken.add("throws " + e.getClass().getSimpleName() + " for a valid key");
        }
        if (granted > limit) broken.add("granted " + granted + " times, over limit " + limit);
        try {
            factory.apply(limit).tryAcquire("never-seen");
        } catch (RuntimeException e) {
            broken.add("unknown key throws " + e.getClass().getSimpleName());
        }
        return broken;
    }

    public static void main(String[] args) {
        Map<String, IntFunction<RateLimiter>> impls = new LinkedHashMap<>();
        impls.put("FixedWindow", FixedWindow::new);
        impls.put("AlwaysAllow", n -> new AlwaysAllow());
        impls.put("RegisteredOnly", n -> new RegisteredOnly(new FixedWindow(n), Set.of("user-1")));
        impls.forEach((name, f) -> {
            List<String> broken = verify(f);
            System.out.println(name + " -> " + (broken.isEmpty() ? "OK" : "VIOLATES: " + broken));
        });
    }
}
```

```text
FixedWindow -> OK
AlwaysAllow -> VIOLATES: [granted 10 times, over limit 3]
RegisteredOnly -> VIOLATES: [unknown key throws IllegalArgumentException]
```

With JUnit Jupiter (JUnit 5 and 6), the same idea becomes an abstract test class (or an interface with `@Test` default methods) with an abstract `createLimiter(int limit)`. Each implementation gets a test subclass that only overrides the factory. A new implementation (Redis, the token bucket in [rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis)) gets its contract checked immediately. If you really need "always allow" in dev, that's configuration (a very high limit), not an implementation that lies about the contract.
::::

### Exercise 2: Choose how far to split the revenue report

Refactor `BookingReportService` so that: a new customer type doesn't change the pricing class; changing the report format doesn't touch pricing logic; it can be tested without SMTP. The AI offers two designs: (A) six interfaces (`IRevenueCalculator`, `ICsvFormatter`, `IReportSender`, `IDiscountPolicy`, `IReportJob`, `DiscountPolicyFactory`), each with one implementation except the policy; (B) four classes, with only `DiscountPolicy` and `ReportSender` as interfaces. Pick one, explain, and say when the formatter deserves an interface. Check with three bookings: 1,000,000 (REGULAR), 2,000,000 (VIP, 10% off), 4,000,000 (CORPORATE, 15% off).

::::deep[Solution to Exercise 2: design B, runnable code and output]
Pick **B**. `DiscountPolicy` has three real implementations; `ReportSender` is an infrastructure boundary. A's other four interfaces each wrap one class: more files, no change made cheaper. Give the formatter an interface when a real second format appears (Excel, JSON for a partner).

```java
import java.math.BigDecimal;
import java.util.*;

public class Report {
    enum CustomerType { REGULAR, VIP, CORPORATE }
    record Booking(String code, CustomerType type, BigDecimal amount) {}

    // O: a new customer type = one more policy
    interface DiscountPolicy { boolean supports(CustomerType t); BigDecimal apply(BigDecimal amount); }

    static final class NoDiscount implements DiscountPolicy {
        public boolean supports(CustomerType t) { return t == CustomerType.REGULAR; }
        public BigDecimal apply(BigDecimal a) { return a; }
    }

    static final class PercentDiscount implements DiscountPolicy {
        private final CustomerType type; private final int percent;
        PercentDiscount(CustomerType type, int percent) { this.type = type; this.percent = percent; }
        public boolean supports(CustomerType t) { return t == type; }
        public BigDecimal apply(BigDecimal a) {
            return a.multiply(BigDecimal.valueOf(100 - percent)).divide(BigDecimal.valueOf(100));
        }
    }

    // S: changes only when pricing rules change (finance)
    static final class RevenueCalculator {
        private final List<DiscountPolicy> policies;
        RevenueCalculator(List<DiscountPolicy> policies) { this.policies = List.copyOf(policies); }
        BigDecimal net(Booking b) {
            return policies.stream().filter(p -> p.supports(b.type())).findFirst()
                    .orElseThrow(() -> new IllegalStateException("no policy for " + b.type()))
                    .apply(b.amount());
        }
    }

    // S: changes only when the format changes (operations)
    static final class CsvFormatter {
        String format(List<Booking> bookings, RevenueCalculator calc) {
            StringBuilder sb = new StringBuilder("code,type,net\n");
            for (Booking b : bookings) {
                sb.append(b.code()).append(',').append(b.type()).append(',')
                  .append(calc.net(b).toPlainString()).append('\n');
            }
            return sb.toString();
        }
    }

    // D: the interface belongs to the business side; SMTP is just one implementation
    interface ReportSender { void send(String to, String body); }

    static final class ConsoleSender implements ReportSender {
        public void send(String to, String body) { System.out.print("to " + to + ":\n" + body); }
    }

    // Orchestration only, no rules
    static final class DailyReportJob {
        private final RevenueCalculator calc; private final CsvFormatter fmt; private final ReportSender sender;
        DailyReportJob(RevenueCalculator calc, CsvFormatter fmt, ReportSender sender) {
            this.calc = calc; this.fmt = fmt; this.sender = sender;
        }
        void run(List<Booking> bookings) { sender.send("finance@hotel.vn", fmt.format(bookings, calc)); }
    }

    public static void main(String[] args) {
        var calc = new RevenueCalculator(List.of(new NoDiscount(),
                new PercentDiscount(CustomerType.VIP, 10), new PercentDiscount(CustomerType.CORPORATE, 15)));
        var bookings = List.of(
                new Booking("B1", CustomerType.REGULAR, new BigDecimal("1000000")),
                new Booking("B2", CustomerType.VIP, new BigDecimal("2000000")),
                new Booking("B3", CustomerType.CORPORATE, new BigDecimal("4000000")));
        new DailyReportJob(calc, new CsvFormatter(), new ConsoleSender()).run(bookings);

        List<String> sent = new ArrayList<>();                 // "test": a fake sender records the body
        new DailyReportJob(calc, new CsvFormatter(), (to, body) -> sent.add(body)).run(bookings);
        System.out.println("captured lines = " + sent.get(0).lines().count());
    }
}
```

```text
to finance@hotel.vn:
code,type,net
B1,REGULAR,1000000
B2,VIP,1800000
B3,CORPORATE,3400000
captured lines = 4
```

Check against the measures in the S part (section 4): changing the VIP discount touches one line of policy configuration; adding a CSV column touches only `CsvFormatter`; tests need no network. There's no interface for `CsvFormatter` because there's no second format yet (YAGNI); `ReportSender` gets one because it's an infrastructure boundary.
::::

### Exercise 3: Read an incident after adding a customer type

On Monday the team adds `STAFF` to the `CustomerType` enum for an internal promotion; deployed at 17:00, all tests green. At 02:00 the nightly report job fails with `IllegalStateException: no policy for STAFF`; 312 STAFF bookings exist, other APIs are fine. Diagnose it, say what you do in the next 15 minutes, and fix the root cause so it can't slip through again.

::::deep[Solution to Exercise 3]
- **Diagnosis**: a variant was added to the enum without a matching `DiscountPolicy` bean. `RevenueCalculator.net` only finds out at run time, on the first STAFF booking; no test had a STAFF booking, so everything stayed green.
- **15 minutes**: deploy a `PercentDiscount(STAFF, 30)` (or a temporary `NoDiscount` if finance agrees) and re-run yesterday's job. Don't hand-edit the report.
- **Root fix**: check at startup that every `CustomerType.values()` has exactly one policy that `supports` it, failing fast instead of at 02:00. Add a parameterized test over every enum value. If the set of customer types is closed and rarely changes, consider a sealed type or a `switch` with no `default` over the enum. The compiler then catches the missing branch (the tradeoff in the O part).
::::

::::deep[References]
Checked November 2026:

- [`java.util.List` Javadoc (Java SE 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html): optional operations, and unmodifiable lists throwing `UnsupportedOperationException`.
- [JUnit User Guide: Test Interfaces and Default Methods](https://docs.junit.org/current/user-guide/); [JUnit 6.0.0 release notes](https://docs.junit.org/6.0.0/release-notes/): JUnit 6, Java 17 or later.
- [JEP 409: Sealed Classes](https://openjdk.org/jeps/409) (Java 17) and [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) (Java 21).
::::

## Remember

- [ ] Each principle stops one kind of change from spreading; name the problem before the definition.
- [ ] SRP by actor; measure by name, who asks, what changes together, tests.
- [ ] Open set of variants: interface; closed set: sealed + `switch`.
- [ ] Liskov: preconditions no stronger, postconditions no weaker, invariants kept; check with contract tests.
- [ ] Empty methods or `UnsupportedOperationException` signal a fat interface.
- [ ] DIP is dependency direction, DI is wiring; the abstraction lives in the business package.
- [ ] Reviewing an AI proposal: drop any interface without a second variant.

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

