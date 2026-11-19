---
title: "SOLID through Java examples: five principles, spotting violations, and when you don't need them"
description: "Single Responsibility by actor, Open/Closed through extension points and when a switch over a sealed type is better, Liskov as a contract (preconditions, postconditions, invariants) checked by contract tests, Interface Segregation by role, how Dependency Inversion differs from DI, and the cost of overdoing SOLID."
date: 2026-11-19
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [solid, srp, liskov-substitution, dependency-inversion, oop-design]
---

"Explain SOLID" opens a lot of interviews, and a memorized list of five definitions usually gets an immediate follow-up: "how do you measure SRP", "is OCP always good", "how is DIP different from DI". This post puts the five principles in one place with Java examples from a booking system, how to spot violations, and the limits of each. Other posts that go deeper on individual parts are linked where they fit.

:::summary
- SOLID is five ways to lower the **cost of change**: a change touches fewer files, fewer people, fewer tests.
- **S**: a class has one **actor** (group of people) who asks it to change; not "one method".
- **O**: add new variants with new code instead of editing running code, through extension points (interfaces, strategies). For a closed set of variants, a `switch` over a sealed type is legitimate too.
- **L**: a subtype keeps its supertype's contract: demands no more (preconditions), promises no less (postconditions), keeps invariants. Check it with a contract test run against every implementation.
- **I**: small interfaces per client role; the tell-tale sign of a violation is an empty method or `throw new UnsupportedOperationException()`.
- **D**: business rules and infrastructure both depend on an abstraction, and **the abstraction belongs to the business side**. DI (Spring injection) is just how you wire it.
- Trap #1: applying SOLID before any real change exists: interfaces with one implementation, a factory for one class, ten classes for one job. Add an extension point when the second variant shows up.

**Picture it:** a good kitchen. Each cook has one job (S), a new dish means a new recipe, not a rebuilt kitchen (O), the cook on the next shift must cook what the menu promises (L), the dishwasher doesn't have to learn knife skills (I), and the kitchen uses standard sockets so any brand of rice cooker plugs in (D).
:::

**At a glance:**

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

## 1. Single Responsibility: one actor, one reason to change

**Key idea:** SRP doesn't say "a class does one thing" or "has few methods"; it says a class should serve **one actor**, one group of people who can ask it to change. Two groups asking for changes to the same class means two responsibilities.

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

How to measure a violation (usable in code review):

- **The name**: the most natural name is `Manager`, `Helper`, `Util`, or needs an "And" (`CalculateAndSend`).
- **Who asks**: list the recent tickets that touched the class; how many different groups did they come from?
- **Change together**: do groups of methods ever change independently? The file's `git log` interleaves "fix format" and "fix discount" commits.
- **Tests**: having to fake SMTP to test pricing is a clear sign.

Split by actor: `RevenueCalculator` (finance), `CsvFormatter` (operations), `ReportSender` (sending infrastructure), and `DailyReportJob` only orchestrates. The full solution is Exercise 1; naming and function splitting are in [clean code](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).

:::pitfall[SRP doesn't mean "the smaller the better"]{level=mid}
Splitting a cohesive 200-line class into ten 20-line classes that always have to change together makes things **worse**: a change now touches ten files instead of one. SRP and cohesion are two sides of one coin: group what changes together, separate what changes for different reasons. A class with 20 methods still follows SRP if all 20 serve one actor (say, a `Money` value object with all its arithmetic).
:::

## 2. Open/Closed: open for extension, closed for modification

**Key idea:** when a new requirement is "add a variant" (customer type, payment gateway, notification channel), design so that adding a variant means adding a class through an extension point (interface, strategy, plugin), not reopening a class that runs fine and is tested.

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

Signs of a violation: `switch`/`if-else` on a type repeated in many places, scattered `instanceof`, every new feature editing the same central class. A full refactoring with Strategy is in [design patterns through refactoring](/en/posts/design-pattern-qua-refactor), and with a handler registry in [Adapter and Factory](/en/posts/adapter-va-factory-pattern).

:::tradeoff[Polymorphism or a `switch` over a sealed type]{level=senior}
The two approaches make different axes easy (the expression problem):

- **Interface + many classes** (classic OCP): adding a new **type** is easy (add a class), adding a new **operation** is hard (edit every class). Fits open sets of variants: payment gateways, plugins, pricing rules the business keeps adding.
- **Sealed interface + pattern `switch`**: adding a new **operation** is easy (one more method with a `switch`), and when you add a type the compiler points at every `switch` that doesn't handle it. Fits closed, stable sets: payment result `Success | Declined | Pending`, order states.

Because the compiler forces exhaustive `switch`es, sealed + `switch` is no longer an "OCP violation" in the dangerous sense: you can't forget a spot. See [sealed types and pattern matching](/en/posts/java-17-21-record-sealed-pattern-matching).
:::

## 3. Liskov Substitution: a subtype keeps its supertype's contract

**Key idea:** anything that works with the supertype must work with any subtype passed in. "Works" means according to the **behavioural contract**, not just the method signature: the compiler checks signatures, while only tests and reviews check contracts.

The four rules of the contract (Design by Contract):

- **Preconditions may not be strengthened**: a subtype doesn't demand more of its inputs. A parent accepts any key; a child that throws for "unregistered" keys violates this.
- **Postconditions may not be weakened**: a subtype promises at least what the parent promised. The parent promises "`true` means the money was taken"; a child returning `true` without charging violates this.
- **Invariants are preserved**: whatever always holds for the parent (balance never negative, list kept sorted) always holds for the child.
- **No new exceptions clients don't expect**: Java blocks new checked exceptions at compile time, but nobody blocks a `RuntimeException`.

The classic `Square extends Rectangle` (setters breaking the rectangle's invariant) is in [inheritance and polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh). Two backend examples that come up more often:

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

- **Read-only collections**: `List.of(...)` is a `List` but `add` throws `UnsupportedOperationException`. The JDK chose this on purpose (an "optional operation", documented in `List`'s Javadoc) to keep the number of interfaces small; the price is that a client holding a `List` can't know whether `add` works. Don't copy it in your own APIs: use types that show the capability (accept `Collection<? extends T>` for reading, return a copy when the client needs to modify).

:::pitfall[Signs that Liskov is being violated]{level=mid}
- A client has to `instanceof` to treat one subtype specially ("if it's a `PremiumAccount` then...").
- A subtype overrides a method with an empty body, `return null`, or `throw new UnsupportedOperationException()`.
- Tests written for the parent fail when run against the child.
- A subtype changes meaning: a "stack" whose `pop()` takes the first element (FIFO), a `divide` that returns 0 for division by zero instead of failing like the parent.

Fixes: split the interface (ISP) so the subtype doesn't take on a contract it can't keep, use composition instead of inheritance, or accept that the two are different types with no parent-child relationship.
:::

## 4. Interface Segregation: interfaces per client role

**Key idea:** don't make clients depend on methods they don't use. Replace one big interface with a few small ones named after roles (role interfaces); a class can still implement several roles.

```java
// A "fat" interface: the receptionist carries room assignment, the accountant carries check-in
interface HotelStaffOperations { void checkIn(Booking b); void assignRoom(Booking b, Room r); void issueInvoice(Booking b); }

// By role
interface CheckInDesk   { void checkIn(Booking b); }
interface RoomAssigner  { void assignRoom(Booking b, Room r); }
interface Invoicing     { void issueInvoice(Booking b); }

class FrontDeskService implements CheckInDesk, RoomAssigner { ... }   // implements exactly the roles it has
```

- The real benefit: clients and tests see only what they need (mock one method instead of ten); changing one method doesn't force recompiling clients that don't use it.
- In Spring Data, instead of having every repository extend `JpaRepository` (30+ methods, `deleteAll` included), you can extend `Repository<T, ID>` and declare only the methods you need: a read-only service has no way to call `delete` by mistake.
- The ISP example with hotel staff and `RoomAssignable` is in [abstract classes and interfaces](/en/posts/abstract-class-va-interface).

## 5. Dependency Inversion: the business owns the abstraction

**Key idea:** high-level modules (business rules) don't depend on low-level modules (database, mail, HTTP clients); both depend on an abstraction, and **the abstraction is defined by what the high-level side needs**, living in the business package. The "inversion" is that the source-code dependency points against the run-time call direction.

```java
// package booking.domain: the business says what it needs, in its own language
public interface ReportSender { void send(String to, String body); }

// package booking.infra.mail: infrastructure depends on the domain, not the other way round
public class SmtpReportSender implements ReportSender { ... }
```

| Concept | What it is | Answers |
| --- | --- | --- |
| Dependency Inversion (DIP) | a design principle | where the interface lives, who `import`s whom |
| Inversion of Control (IoC) | a broader principle: the framework calls your code | who drives the flow |
| Dependency Injection (DI) | a technique: dependencies are passed in from outside (constructor) | how an object gets its dependencies |

DI without DIP: Spring injects a concrete `JpaBookingRepository`, or the "business" interface returns Spring Data's `Page<BookingEntity>`, so the business still depends on infrastructure. DIP without a container: `new` the adapter in `main` and pass it in. More in [IoC and DI](/en/posts/ioc-va-dependency-injection), and DIP across a whole codebase becomes hexagonal/clean architecture in [codebase architecture](/en/posts/kien-truc-layered-hexagonal-clean).

## 6. When SOLID hurts

**Key idea:** SOLID lowers the cost of changes that are **known or very likely**; applied to imaginary changes it only adds classes, indirection and harder reading.

- **An interface with exactly one implementation** "for future extension" is usually unnecessary. Reasonable exception: boundaries with infrastructure (repositories, gateways) so business logic can be tested without real infrastructure, which is the point of DIP.
- **Rule of three**: consider an extension point when the second variant appears, extract it at the third. By then you know what actually varies.
- **Measure by cost of change**, not by how many principles you "follow": how many files a typical business change touches, how many tests it breaks, how many people must review it.
- KISS and YAGNI (don't build what isn't needed yet) balance SOLID; see the complexity section of [clean code](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).

:::tradeoff[SOLID at class level and at system level]{level=senior}
The same ideas show up at larger scale: SRP becomes "one service per bounded context, owned by one team"; OCP becomes API versioning and events so new consumers don't require changing producers; LSP becomes API backward compatibility (a new version doesn't require new mandatory fields or drop promised ones); ISP becomes client-specific APIs (BFF); DIP becomes ports and adapters. The cost at system level is much higher (network, operations), so the bar for "worth it" is higher too: don't split a microservice just because of SRP. See [microservice boundaries](/en/posts/microservices-ranh-gioi-service).
:::

## Exercises

### Exercise 1: refactor the revenue report with S, O and D

**Task:** refactor `BookingReportService` from section 1 so that: a new customer type doesn't change the pricing class; changing the report format doesn't touch pricing logic; it can be tested without SMTP. Run it with three bookings: 1,000,000 (REGULAR), 2,000,000 (VIP, 10% off), 4,000,000 (CORPORATE, 15% off).

::::deep[Solution to Exercise 1]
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

Check against the measures from section 1: changing the VIP discount touches one line of policy configuration; adding a CSV column touches only `CsvFormatter`; tests need no network. There's no interface for `CsvFormatter` because there's no second format yet (YAGNI); `ReportSender` gets one because it's an infrastructure boundary.
::::

### Exercise 2: a contract test for Liskov

**Task:** the interface `RateLimiter { boolean tryAcquire(String key); }` has a contract: each key gets at most `limit` `true` results; a never-seen key is valid (no exception). Write one contract check that runs against every implementation, and use it to catch two violators: `AlwaysAllow` (always `true`, "for the dev environment") and `RegisteredOnly` (throws for unregistered keys).

::::deep[Solution to Exercise 2]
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

With JUnit 5, the same idea becomes an abstract test class (or an interface with `@Test` default methods) with an abstract `createLimiter(int limit)`; each implementation gets a test subclass that only overrides the factory. A new implementation (Redis, the token bucket in [rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis)) gets its contract checked immediately. If you really need "always allow" in dev, that's configuration (a very high limit), not an implementation that lies about the contract.
::::

## Remember

- Explain SRP in terms of actors and give three ways to measure whether a class violates it.
- Know when to use an extension point (interface) and when a `switch` over a sealed type is better.
- State Liskov's four contract rules and how to check them with a contract test.
- Recognize a fat interface by empty methods or `UnsupportedOperationException`.
- Tell DIP, IoC and DI apart, and know which package the abstraction belongs in.
- Know when applying SOLID is overdoing it.

## Interview questions

:::interview[What is SOLID and why do we need it in day-to-day work?]{level=junior}
**Five object-oriented design principles (Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion) aimed at lowering the cost of changing code.**

Day to day it shows up as: changing a business rule touches one place (S), adding a payment gateway doesn't reopen old code (O), a new implementation doesn't break code using the interface (L), test mocks stub only a few methods (I), business logic is tested without a real database (D). Add the limit: applied to changes that haven't happened, it becomes over-engineering.
:::

:::interview[What is a "responsibility" in SRP? How do you measure whether a class violates SRP?]{level=mid}
**A responsibility is a reason to change, tied to an actor, the group of people who can ask the class to change; a class violates SRP when it serves several actors.**

Measures: the name needs "And" or is a `Manager`/`Helper`; tickets touching the class come from several groups; method groups change independently in `git log`; testing one part requires faking an unrelated one (testing pricing needs SMTP). Example: an `AuthenticationManager` that checks passwords, issues JWTs, writes audit logs and emails suspicious-login alerts serves four actors (security, API, compliance, product); split it into `CredentialVerifier`, `TokenIssuer`, `AuditLogger`, `LoginAlertNotifier` with a thin orchestrator.
:::

:::interview[Is Open/Closed always good? How do you spot code that violates OCP?]{level=mid}
**No; it pays off when new variants really keep appearing, while extension points for things that never change only add indirection.**

Signs of violation: `switch`/`if-else` on a type repeated in many places, scattered `instanceof`, `new` of concrete implementations inside business code, every feature editing the same central class. For a closed, stable set of variants, a sealed interface + exhaustive `switch` is a good choice because the compiler catches the spot you forgot. Pragmatically: add the extension point when the second or third variant shows up.
:::

:::interview[How do OCP and Dependency Inversion relate? Is inheritance a good way to achieve OCP?]{level=senior}
**OCP is usually achieved through DIP: business code depends on an abstraction, so implementations can be replaced or added without touching it.**

Inheritance achieves OCP but couples tightly: subclasses depend on parent details (the fragile base class problem), the choice is fixed at compile time, and Liskov breaks easily. Composition (injecting a strategy through an interface) is more flexible: swap at run time, test separately, combine behaviours. Template Method still has its place when the algorithm skeleton really is fixed; the full comparison is in [Template Method or composition](/en/posts/template-method-va-composition).
:::

:::interview[What is Liskov Substitution? Give a violation other than Square/Rectangle.]{level=mid}
**Anything using the supertype must work when given a subtype: the subtype demands no more of its inputs, promises no less in its outputs, keeps invariants and throws no surprising exceptions.**

Backend examples: a `PaymentGateway` promising "Charged means the money was taken" with a fake implementation that always returns Charged; a `RateLimiter` implementation throwing for unregistered keys; `List.of` throwing `UnsupportedOperationException` on `add` (a deliberate JDK trade-off). How to catch it: a contract test written once for the interface and run against every implementation; in code, a client that needs `instanceof` to treat one subtype specially.
:::

:::interview[How does Interface Segregation differ from Single Responsibility?]{level=mid}
**SRP looks from the implementing class's side (how many reasons it changes for); ISP looks from the client's side (how many unused methods it is forced to depend on).**

A class can satisfy SRP while its interface is still too big for each client; then split the interface by role (`CheckInDesk`, `RoomAssigner`) and let the class implement both. Signs of an ISP violation: implementations leave methods empty or throw `UnsupportedOperationException`, test mocks must stub many unrelated methods, changing one method forces recompiling clients that don't use it.
:::

:::interview[Explain the D in SOLID. How is it different from Dependency Injection?]{level=mid}
**Dependency Inversion: high- and low-level modules both depend on an abstraction, and the abstraction belongs to the high-level side (defined by business needs, placed in the business package); DI is the technique of passing dependencies in from outside.**

DI without DIP: Spring injects a concrete `JpaBookingRepository`, or the repository interface returns Spring Data types, so the business still depends on infrastructure. DIP without a DI container: `new` the adapter in `main` and pass it through constructors. In practice they go together: DIP shapes the dependencies, Spring wires them.
:::

:::interview[Why does Spring recommend "code to an interface"? Do you always need an interface?]{level=senior}
**Because depending on an interface lets you swap implementations (tests, environments, vendors) and lets Spring create JDK proxies for AOP; but it isn't always needed.**

Worth an interface: infrastructure boundaries (repositories, gateways, senders), places with several real implementations, a module's public API. Not needed: an internal service with one implementation nobody swaps; Spring Boot proxies with CGLIB by default, so `@Transactional` works on classes. A one-implementation interface "just in case" makes code longer and navigation harder without buying anything.
:::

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
