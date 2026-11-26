---
title: "Design patterns through refactoring: Strategy"
description: "Learn Strategy by refactoring a data-sync class full of if/else: the starting smell, extracting the interface step by step, strategies as lambdas and functional interfaces, picking a strategy in Spring with a registry, and the traps around state, thread safety and rounding money."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [strategy-pattern, open-closed-principle, functional-interface, refactoring]
---

> **Design patterns through refactoring** series: **1. Strategy** · [2. Template Method and composition](/en/posts/template-method-va-composition) · [3. Observer and Spring events](/en/posts/observer-pattern-va-spring-event) · [4. Adapter and Factory](/en/posts/adapter-va-factory-pattern)

A pattern isn't something you deliberately "apply": it shows up **after** a specific smell, as a shared name for a fix ("make that a strategy"). This post refactors a data-sync class full of `if/else` into Strategy, then uses Strategy with lambdas and in Spring. Read first: [Abstract classes and interfaces](/en/posts/abstract-class-va-interface) and [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection), since the Spring parts rely on constructor injection.

:::summary
- Strategy's smell: **the same question** (`online?`, which type?) asked again in many methods.
- Strategy = pull "how to do it" into an interface, one class per way; the context holds one reference.
- Strategy only **moves** the branch: the decision lives in one place (config, registry, Observer).
- `if/else` for 2–3 stable branches, an enum with behaviour for a closed set, Strategy for an open set.
- A one-method interface is a functional interface: a lambda is a strategy, and strategies compose.
- Spring: inject `List<Strategy>`, build a `Map` by key, check duplicates/gaps at startup.
- Trap #1: a stateful strategy as a shared singleton bean mixes users' data together.

**Picture it:** the context is a drill and the strategy is the bit: swap the bit to change how it works, and the drill never needs to know how many bits exist.
:::

**At a glance:**

```mermaid
flowchart TD
  SM["Smell: same question repeated"] --> Q{Set of options?}
  Q -->|"2–3 fixed branches"| IF["if/else"]
  Q -->|closed set| EN[Enum with methods]
  Q -->|"open set / dependencies"| ST[Strategy]
  ST --> CTX[Context holds one reference]
  ST --> LB["Lambdas, composite"]
  ST --> SP["Spring: List → Map, check at startup"]
  SP -.->|trap| SF[Stateful shared strategy]
```

::::sheet
### Reading a pattern from its smell
Every pattern goes through four questions: what's the **smell**, how to refactor, what you gain, what you pay. A pattern without a smell is **over-engineering**.

| Smell | Pattern |
| --- | --- |
| Same "mode" `if` in many methods | Strategy |
| Same step order, a few steps differ | Template Method |
| Calling every interested party directly | Observer |
| Library interface doesn't fit | Adapter |

### Moving "how" behind an interface
The smell isn't "there's an `if`" but **the same question** (`online?`) asked in many places. Each way becomes a class; the **context** holds one reference and just calls it.

```mermaid
flowchart TD
  M["DataSyncManager (context)"] -->|"strategy.sync(data)"| S["SyncStrategy"]
  S --> C["CloudSync: upload to cloud"]
  S --> L["LocalSync: queue on device"]
  S --> D["Lambda: dry-run"]
```

### Strategy only moves the branch
The "which strategy" decision still happens somewhere. Put it in **exactly one place**, never repeated at every call site.

- At startup: `@ConditionalOnProperty`, changing needs a restart
- Per request: a registry keyed by type, handle unknown keys
- On state change (network, flag): Observer tells the context
- Avoid: the decision scattered across callers

### A lambda is a strategy
A one-method interface is a **functional interface**, so a lambda is a strategy. Combining strategies (**composite**) is plain code, no class hierarchy.

```java
@FunctionalInterface
interface DiscountPolicy {
  BigDecimal discount(BigDecimal sub, int nights);

  static DiscountPolicy bestOf(
      List<DiscountPolicy> ps) {
    return (sub, n) -> ps.stream()
        .map(p -> p.discount(sub, n))
        .max(BigDecimal::compareTo)
        .orElse(BigDecimal.ZERO);
  }
}
```

### Strategy in Spring
Spring injects every bean of an interface as a **`List`**; the service builds a `Map` by key. `toUnmodifiableMap` throws on duplicate keys, so config mistakes show up **at startup**.

```java
public PricingService(List<DiscountPolicy> all) {
  this.policies = all.stream().collect(
      Collectors.toUnmodifiableMap(
          DiscountPolicy::code, p -> p));
}
// unknown key: throw IllegalArgumentException
```

### Remember
- `if/else` for 2–3 branches that never change.
- Enum with methods for a closed set in one module.
- Strategy for an open set, with dependencies, or to mock.
- Shared strategies must be stateless.
### Interview points
- When to extract a Strategy? → The same question repeats across methods.
- Does Strategy remove the `if`? → No, it moves the decision to one place.
- Pick a strategy by key in Spring? → Inject a `List`, build a `Map`, check at startup.
### Common mistakes
- A stateful strategy as a singleton bean: users' data gets mixed.
- Negative discount amounts, so readers subtract and overcharge.
- One-implementation interfaces, two-branch strategies that never change.
::::

## 1. How to read a pattern in this series

**Key idea:** each pattern goes through four questions: what's the smell, how do we refactor, what do we gain, what do we pay.

| | Usually |
| --- | --- |
| Gained | New variants without editing existing code (Open/Closed Principle), parts testable in isolation |
| Paid | More classes, another layer of indirection, logic spread over more files |

| Smell | Pattern usually used to fix it | Post |
| --- | --- | --- |
| An `if/else` or `switch` on a "mode", repeated across methods | Strategy | this one |
| Several flows with the same order of steps, differing in a few | Template Method, or composition | [part 2](/en/posts/template-method-va-composition) |
| A class has to call every class that cares about its changes | Observer | [part 3](/en/posts/observer-pattern-va-spring-event) |
| A library's interface doesn't match the one you need | Adapter | [part 4](/en/posts/adapter-va-factory-pattern) |
| Object creation scattered around, concrete `new` everywhere | Factory | [part 4](/en/posts/adapter-va-factory-pattern) |

:::pitfall[Applying a pattern before there's a smell is over-engineering]{level=mid}
An interface with one implementation, a factory returning one type, a two-branch strategy that never changes: each adds a file and indirection and buys nothing. Wait for the second or third change of the same kind (the rule of three).
:::

::::deep[Open/Closed, indirection and the review question]
- Open/Closed Principle: open for extension, closed for modification.
- Indirection: one more interface to jump through before the real code.
- In review, ask "where will the third variant come from, and when?", not "is this the correct pattern?".
- The example code runs on JDK 21.
::::

## 2. Strategy: online/offline data sync

**Key idea:** push to the cloud when online, store on the device when offline; each mode becomes a strategy so the sync class stops branching.

### 2.1. v0: one boolean, branches everywhere

The smell isn't "there's an `if`" but **the same question** (`online?`) asked in many places. Adding a "Wi-Fi only" mode means editing a class that already works, which breaks Open/Closed.

::::deep[The four drawbacks of v0]
- Every call re-checks the network status.
- Business logic is tied to the network mode.
- The `if/else` keeps growing (sync, retry, conflict handling and progress reporting all branch).
- Adding a "Wi-Fi only" mode means editing a class that already works, which breaks Open/Closed.
- Each mode is a chunk of behaviour big enough to live on its own; v0 holds an `online` flag and every method branches on it.
::::

```java
static class DataSyncManagerV0 {
    private boolean online;
    DataSyncManagerV0(boolean online) { this.online = online; }
    void setOnline(boolean online) { this.online = online; }

    void sync(String data) {
        if (online) {
            System.out.println("v0 upload to cloud: " + data);
        } else {
            System.out.println("v0 save locally: " + data);
        }
        // ...and the same if (online) again in retry(), conflict(), progress()...
    }
}
```

For a closed set of variants, a sealed interface with a pattern-matching `switch`, or guard clauses, are sometimes enough and simpler: see [Code that humans and AI can read: naming, functions and control flow](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).

::::deep[Guard clauses and SRP/OCP]
Guard clause: handle the edge case and return early. The clean code post also covers SRP/OCP at the class level.
::::

### 2.2. Refactor: the varying part becomes an interface

"How to do it" becomes an interface with one class per way; the context holds a reference and calls it directly.

```java
interface SyncStrategy {
    void sync(String data);
}

static final class CloudSync implements SyncStrategy {
    public void sync(String data) { System.out.println("upload to cloud: " + data); }
}

static final class LocalSync implements SyncStrategy {
    private final List<String> pending = new java.util.ArrayList<>();
    public void sync(String data) {
        pending.add(data);
        System.out.println("queued locally (" + pending.size() + " pending): " + data);
    }
}

static final class DataSyncManager {
    private volatile SyncStrategy strategy;            // swapped at runtime by another thread
    DataSyncManager(SyncStrategy initial) { this.strategy = initial; }
    void use(SyncStrategy next) { this.strategy = next; }
    void sync(String data) { strategy.sync(data); }   // no if/else left here
}
```

```java
var manager = new DataSyncManager(new CloudSync());
manager.sync("prefs");
manager.use(new LocalSync());
manager.sync("images");
manager.use(data -> System.out.println("dry-run, would sync: " + data)); // a lambda is a strategy too
manager.sync("logs");
```

```
upload to cloud: prefs
queued locally (1 pending): images
dry-run, would sync: logs
```

| Gained | Paid |
| --- | --- |
| `DataSyncManager` doesn't know how many modes exist; "Wi-Fi only" is one new class | Three more types |
| Each strategy can be tested on its own | Readers jump between files to see what "sync" does |

### 2.3. Strategy moves the branch; it doesn't delete it

After the refactor, `main` still checks the network and calls `setSyncStrategy` every time the status changes. Put the decision in **exactly one place**:

| When to pick | Mechanism | Price |
| --- | --- | --- |
| At startup | `@ConditionalOnProperty`, profiles | Changing needs a deploy or restart |
| Per request | A registry looked up by key (section 2.5, [part 4](/en/posts/adapter-va-factory-pattern)) | Handle unknown keys, check config at startup |
| On state change | Observer ([part 3](/en/posts/observer-pattern-va-spring-event)) | Thread safety when swapped mid-flight |

:::tradeoff[Strategy, if/else, or an enum with behaviour]{level=mid}
- **`if/else` / `switch`**: two or three short branches that rarely change and live in one place.
- **An enum with an abstract method**: a **closed** set in the same module (order states); the compiler forces every constant to implement it.
- **Strategy**: an **open** set, variants with their own dependencies, a runtime choice, or something to mock in tests.
:::

:::pitfall[A stateful strategy can't be a shared singleton]{level=mid}
`LocalSync` holds `pending`. As a singleton Spring bean for every user, users' data gets mixed and an `ArrayList` is written by several threads at once. Shared strategies should be **stateless**.
:::

::::deep[Choosing the strategy, and state]
- Configuration: simplest, no runtime cost. Registry: keys like listing type, carrier, promo code; flexible but you must check the configuration is complete. Observer: the object owning the state (network, a feature flag) notifies whoever cares, and reacts immediately.
- What to avoid: repeating the decision at every call site; the old smell has just moved.
- An enum with an abstract method: each constant implements its own behaviour. Strategy fits variants in other modules, plugins, configuration, or ones that call an API or read the DB.
- Strategy's price is indirection: don't pay it for two branches that will never change.
- Shared strategies: data only comes in through parameters. If state is unavoidable, create an instance per use (a factory, prototype scope) and make it thread-safe.
- The field holding the strategy in the context needs `volatile` (or synchronisation) if another thread can swap it.
::::

### 2.4. Strategy in modern Java: functional interfaces and lambdas

A one-method strategy is a functional interface, so a lambda is a strategy. Example: a `DiscountService` giving 5% off stays of 3 nights or more.

```java
@FunctionalInterface
interface DiscountPolicy {
    /** Returns a non-negative discount amount. */
    BigDecimal discount(BigDecimal subtotal, int nights);

    DiscountPolicy NONE = (subtotal, nights) -> BigDecimal.ZERO;

    static DiscountPolicy longStay(int minNights, String rate) {
        BigDecimal r = new BigDecimal(rate);
        return (subtotal, nights) -> nights >= minNights ? subtotal.multiply(r) : BigDecimal.ZERO;
    }

    /** Policies don't stack: the guest gets the best one. */
    static DiscountPolicy bestOf(List<DiscountPolicy> policies) {
        return (subtotal, nights) -> policies.stream()
                .map(p -> p.discount(subtotal, nights))
                .max(BigDecimal::compareTo)
                .orElse(BigDecimal.ZERO);
    }
}

record Price(BigDecimal subtotal, BigDecimal discount, BigDecimal total) {}

static Price price(List<BigDecimal> nightly, DiscountPolicy policy) {
    BigDecimal subtotal = nightly.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal discount = policy.discount(subtotal, nightly.size()).setScale(2, RoundingMode.HALF_EVEN);
    return new Price(subtotal, discount, subtotal.subtract(discount));
}
```

`bestOf` is a **composite strategy**: built from other strategies, no class hierarchy.

::::deep[Running DiscountPolicy and its output]
```java
var nightly = List.of(new BigDecimal("33.33"), new BigDecimal("33.33"), new BigDecimal("33.34"));
System.out.println(price(nightly, DiscountPolicy.NONE));
System.out.println(price(nightly, DiscountPolicy.longStay(3, "0.05")));
var best = DiscountPolicy.bestOf(List.of(DiscountPolicy.longStay(3, "0.05"), DiscountPolicy.longStay(7, "0.12")));
System.out.println(price(nightly, best));

BigDecimal raw = new BigDecimal("100.00").multiply(BigDecimal.valueOf(-0.05));
System.out.println("raw negative discount = " + raw + " (scale " + raw.scale() + ")");
```

```
Price[subtotal=100.00, discount=0.00, total=100.00]
Price[subtotal=100.00, discount=5.00, total=95.00]
Price[subtotal=100.00, discount=5.00, total=95.00]
raw negative discount = -5.0000 (scale 4)
```
::::

:::pitfall[A negative discount and no rounding are two hidden conventions that breed bugs]{level=mid}
Keep the discount **non-negative** and say so in the Javadoc; round **once**, in one place, to the currency's digits (`Currency.getDefaultFractionDigits()`), with an agreed `RoundingMode`.
:::

::::deep[Why a negative discount breeds bugs]
The original code returns the discount as a **negative number** (`subtotal × -0.05`) and computes `total = subtotal + discount`. Anyone skimming writes `subtotal - discount` and charges **more** than the base price. `BigDecimal` multiplication doesn't round: `100.00 × -0.05` gives `-5.0000` (scale 4), and odd prices give more digits than the currency allows.
::::

### 2.5. Strategy in Spring

Spring injects every bean of an interface as a `List` (or a `Map<String, T>` keyed by bean name); the service builds a registry by key. It needs Spring, so I didn't run it here:

```java
public interface DiscountPolicy {
    String code();                                   // "LONG_STAY", "EARLY_BIRD"...
    BigDecimal discount(BigDecimal subtotal, int nights);
}

@Service
public class PricingService {
    private final Map<String, DiscountPolicy> policies;

    public PricingService(List<DiscountPolicy> all) {             // Spring injects every DiscountPolicy bean
        this.policies = all.stream().collect(Collectors.toUnmodifiableMap(DiscountPolicy::code, p -> p));
        // toUnmodifiableMap throws IllegalStateException on duplicate codes: a startup error, not a runtime one
    }

    public BigDecimal discountFor(String code, BigDecimal subtotal, int nights) {
        var policy = policies.get(code);
        if (policy == null) throw new IllegalArgumentException("unknown discount " + code);
        return policy.discount(subtotal, nights);
    }
}
```

Two other options: `@Qualifier("longStay")` when the call site always uses one strategy, `@ConditionalOnProperty` when configuration picks one for the whole app (for example `storage.mode=s3|local`).

::::deep[toMap throws on duplicate keys]
:::til[Collectors.toMap and toUnmodifiableMap throw on duplicate keys]{level=mid}
When two elements share a key, `toMap(keyFn, valueFn)` / `toUnmodifiableMap` throw `IllegalStateException: Duplicate key ...` instead of silently overwriting like `HashMap.put`. For a strategy registry that's exactly what you want: two beans with the same code is a configuration error, so it should surface at startup. Only pass a merge function `(a, b) -> ...` when duplicate keys are genuinely expected.
:::
::::

## Exercises

### Exercise 1: Refactor shipping fees into Strategy

**Task:** a method computes shipping fees with `if/else` for three carriers: express charges 30,000 VND + 8,000/kg; economy charges 15,000 + 500/km and is free for orders of 500,000 or more; in-store pickup is free. Turn it into Strategy chosen by carrier, so a new carrier needs no edits to existing code and missing configuration is caught at startup. Results must match the old code exactly.

::::deep[Solution to Exercise 1: an EnumMap registry that checks duplicates and gaps]
```java
interface FeeStrategy {
    Carrier carrier();
    BigDecimal fee(Parcel p);
}

static final class ExpressFee implements FeeStrategy {
    public Carrier carrier() { return Carrier.EXPRESS; }
    public BigDecimal fee(Parcel p) { return new BigDecimal("30000").add(p.weightKg().multiply(new BigDecimal("8000"))); }
}

static final class EconomyFee implements FeeStrategy {
    private static final BigDecimal FREE_FROM = new BigDecimal("500000");
    public Carrier carrier() { return Carrier.ECONOMY; }
    public BigDecimal fee(Parcel p) {
        if (p.orderValue().compareTo(FREE_FROM) >= 0) return BigDecimal.ZERO;
        return new BigDecimal("15000").add(BigDecimal.valueOf(p.distanceKm()).multiply(new BigDecimal("500")));
    }
}

static final class PickupFee implements FeeStrategy {
    public Carrier carrier() { return Carrier.PICKUP; }
    public BigDecimal fee(Parcel p) { return BigDecimal.ZERO; }
}

static final class ShippingCalculator {
    private final Map<Carrier, FeeStrategy> strategies = new EnumMap<>(Carrier.class);

    ShippingCalculator(List<FeeStrategy> all) {                 // in Spring: constructor-inject List<FeeStrategy>
        all.forEach(s -> {
            if (strategies.put(s.carrier(), s) != null) throw new IllegalStateException("duplicate " + s.carrier());
        });
        for (Carrier c : Carrier.values())
            if (!strategies.containsKey(c)) throw new IllegalStateException("missing " + c);
    }

    BigDecimal fee(Carrier c, Parcel p) {
        return strategies.get(c).fee(p).setScale(0, RoundingMode.HALF_UP);   // VND: whole dong
    }
}
```

Compared against the old method on two parcels (1.25 kg/12 km/200,000 order and 3 kg/40 km/650,000 order), with no `MISMATCH` line:

```
EXPRESS  1.25kg/12km -> 40000
ECONOMY  1.25kg/12km -> 21000
PICKUP   1.25kg/12km -> 0
EXPRESS  3kg/40km -> 54000
ECONOMY  3kg/40km -> 0
PICKUP   3kg/40km -> 0
```

- Each strategy declares which carrier it serves (`carrier()`), so the registry needn't know the list of carriers.
- The duplicate and missing checks in the constructor turn configuration mistakes into startup failures.
- What a senior adds: characterization tests comparing old and new code on many random inputs before deleting the old code; moving the numbers (30,000, 8,000...) into versioned configuration if the business changes prices often.
::::

## Remember

- [ ] The smell worth a Strategy is the same question repeated across methods, not "there's an `if`".
- [ ] The "which strategy?" decision lives in one place: configuration, a registry or an Observer.
- [ ] `if/else` for few fixed branches, an enum for a closed set, Strategy for an open set.
- [ ] Shared strategies in Spring must be stateless.
- [ ] A Spring registry must fail at startup on duplicates or gaps.
- [ ] Discounts are non-negative; round once, in one place.

## Useful phrases for interviews

- "The smell wasn't the `if` itself; it was the same question being asked in five different methods."
- "Strategy doesn't remove the decision, it moves it to one place: a registry, a config property or an observer."
- "Each strategy declares its own key, and the registry fails at startup if a type is missing."
- "Shared strategies should be stateless, because Spring beans are singletons by default."
- "For two branches that never change, a plain if is cheaper than a strategy interface."
- "We round money once, in one place, to the currency's number of decimals."
- "Before refactoring legacy code, I pin its behaviour down with characterization tests."
