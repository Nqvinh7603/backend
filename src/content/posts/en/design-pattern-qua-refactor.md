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

Learning design patterns from definitions and UML diagrams tends to leave the wrong impression: that a pattern is something you deliberately "apply" to code. In practice a pattern shows up **after** a specific smell: an `if/else` chain that keeps growing, a method you edit every time a new product type appears, a class that knows far too much about another. A pattern is the name of a fix many people have used before, so a team can talk about it in two words ("make that a strategy").

This series follows that route. Each pattern starts from v0 code with a problem, gets refactored step by step, and ends with what we gained and what it cost. The examples come from the course's sample code (a data-sync component for a mobile app, the booking flow of an Airbnb-style project in Spring Boot 3, an adapter for a payment gateway); I rewrote them as my own code that runs on JDK 21. This first post covers Strategy, the simplest pattern and the foundation for the other three.

Read first: [Abstract classes and interfaces](/en/posts/abstract-class-va-interface) and [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection), since the Spring parts rely on constructor injection.

## 1. How to read a pattern in this series

Each pattern is presented through four questions:

1. **What's the smell?** Which signal in the v0 code says something is wrong.
2. **How do we refactor?** Step by step, with code that still runs after every step.
3. **What do we gain?** Usually: new variants without editing existing code (the Open/Closed Principle), and parts that can be tested in isolation.
4. **What do we pay?** More classes, another layer of indirection, logic spread over more files. Every pattern has a price.

| Smell | Pattern usually used to fix it | Post |
| --- | --- | --- |
| An `if/else` or `switch` on a "mode", repeated across methods | Strategy | this one |
| Several flows with the same order of steps, differing in a few steps | Template Method, or composition | [part 2](/en/posts/template-method-va-composition) |
| A class has to call every class that cares about its changes | Observer | [part 3](/en/posts/observer-pattern-va-spring-event) |
| A library's interface doesn't match the one you need | Adapter | [part 4](/en/posts/adapter-va-factory-pattern) |
| Object creation scattered around, concrete `new` everywhere | Factory | [part 4](/en/posts/adapter-va-factory-pattern) |

:::pitfall[Applying a pattern before there's a smell is over-engineering]{level=mid}
An interface with exactly one implementation, a factory that only ever returns one type, a strategy with two branches that never change: each one adds a file and a layer of indirection and buys nothing. The practical rule: wait for the second or third change of the same kind (the rule of three) before extracting. In review, the right question is "where will the third variant come from, and when?", not "is this the correct pattern?".
:::

## 2. Strategy: online/offline data sync

### 2.1. v0: one boolean, branches everywhere

The problem: a mobile app syncs user data periodically. With a connection it pushes to the cloud; without one it stores data on the device. The v0 code in the sample repo is a class holding an `isOnline` flag, and every method branches on it. The author listed four drawbacks right in the comments, which I'll summarise:

- Every call re-checks the network status.
- Business logic is tied to the network mode.
- The `if/else` keeps getting more complex (sync, retry, conflict handling and progress reporting all branch).
- Adding a mode (say, "sync on Wi-Fi only") means editing a class that already works, which breaks Open/Closed.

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

The smell isn't "there's an `if`". The smell is that **the same question** (`online?`) gets asked in many places, and each mode is a chunk of behaviour big enough to live on its own.

### 2.2. Refactor: the varying part becomes an interface

Strategy pulls "how to do it" out into an interface, one class per way of doing it, and the object that uses it (the context) holds just a reference:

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

Gained: `DataSyncManager` doesn't know how many modes exist; "Wi-Fi only" is one new class; each strategy can be tested on its own. Paid: three more types, and a reader has to jump between files to find out what "sync" actually does.

### 2.3. Strategy moves the branch; it doesn't delete it

In the sample repo, after the refactor, the app's `main` still checks the network itself and calls `setSyncStrategy`, and that check is repeated every time the status changes. The decision "which strategy?" still has to happen **somewhere**. There are three sensible places:

:::tradeoff[Picking the strategy at startup, per request, or on state change]{level=mid}
- **At startup, from configuration**: Spring picks a bean by property (`@ConditionalOnProperty`) or profile. The simplest option with no runtime cost, but changing the behaviour needs a deploy or restart.
- **From request data**: a registry looked up by key (listing type, carrier, promo code), see section 2.5 below and [part 4](/en/posts/adapter-va-factory-pattern). Flexible per request, but you have to handle unknown keys and check the configuration is complete at startup.
- **When system state changes** (network, a feature flag): the object that owns the state notifies whoever cares, i.e. Observer; the sample repo goes exactly that way in [part 3](/en/posts/observer-pattern-va-spring-event). Reacts immediately, but you need thread safety when the strategy is swapped mid-flight.
What to avoid: repeating the decision at every call site, because then the old smell has just moved.
:::

:::tradeoff[Strategy, if/else, or an enum with behaviour]{level=mid}
- **`if/else` or `switch`**: fine for two or three short branches that rarely change and appear in one place only. You read one spot and understand all of it.
- **An enum with an abstract method** (each constant implements its own behaviour): good when the set of variants is **closed** and lives in the same module, like order states. The compiler forces you to implement every constant.
- **Strategy (interface + classes)**: good when the set is **open** (other modules, plugins, configuration), each variant has its own dependencies (calls an API, reads the DB), it has to change at runtime, or you need to mock it in tests.
Strategy's price is indirection: don't pay it for two branches that will never change.
:::

:::pitfall[A stateful strategy can't be a shared singleton]{level=mid}
`LocalSync` above holds a `pending` list. If it's a Spring bean (singleton by default) used for every user, users' data gets mixed together and an `ArrayList` gets written by several threads at once. Shared strategies should be **stateless** (all data comes in through parameters); if state is unavoidable, create an instance per use (a factory, or prototype scope) and make it thread-safe. The field holding the strategy in the context also needs `volatile` (or synchronisation) if another thread can swap it.
:::

### 2.4. Strategy in modern Java: functional interfaces and lambdas

When a strategy has a single method it's a functional interface, and a lambda is a strategy. Take booking discounts (the sample repo has a `DiscountService` that gives 5% off stays of 3 nights or more):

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

`bestOf` is a **composite strategy**: a strategy built out of other strategies. That's the strength of functional interfaces: you combine behaviour with ordinary code instead of another class hierarchy.

:::pitfall[A negative discount and no rounding are two hidden conventions that breed bugs]{level=mid}
The original code returns the discount as a **negative number** (`subtotal × -0.05`) and computes `total = subtotal + discount`. Anyone skimming it will write `subtotal - discount` and charge **more** than the base price. On top of that, `BigDecimal` multiplication doesn't round: `100.00 × -0.05` gives `-5.0000` (scale 4), and with odd prices you get more digits than the currency allows. Fix: make the discount always **non-negative** and say so in the Javadoc; round **once**, in one place, to the currency's digits (`Currency.getDefaultFractionDigits()`), with a `RoundingMode` the business has signed off on.
:::

### 2.5. Strategy in Spring

Spring does the "registration" for you: every bean implementing an interface can be injected as a `List` or a `Map<String, T>` (keyed by bean name). Here's the usual shape (it needs Spring, so I didn't run it for this post):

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

:::til[Collectors.toMap and toUnmodifiableMap throw on duplicate keys]{level=mid}
Building a registry with `Collectors.toMap(keyFn, valueFn)` or `toUnmodifiableMap` when two elements share a key gives you `IllegalStateException: Duplicate key ...`, instead of the later one silently overwriting like `HashMap.put`. For a strategy registry that's exactly what you want: two beans declaring the same code is a configuration error, so it should surface at startup. Only pass a merge function `(a, b) -> ...` when duplicate keys are genuinely expected.
:::

Two other options: `@Qualifier("longStay")` when the call site always uses one strategy, and `@ConditionalOnProperty` when configuration picks the strategy for the whole application (for example `storage.mode=s3|local`).

## Exercises

### Exercise 1: Refactor shipping fees into Strategy

Task (paraphrased): a method computes shipping fees with `if/else` for three carriers: express charges 30,000 VND plus 8,000 per kg; economy charges 15,000 plus 500 per km and is free for orders of 500,000 or more; in-store pickup is free. Turn it into Strategy, chosen by carrier, so a new carrier needs no edits to existing code and missing configuration is caught at startup. Results must match the old code exactly.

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

Why it works: each strategy declares which carrier it serves (`carrier()`), so the registry needn't know the list of carriers. The duplicate and missing checks in the constructor turn configuration mistakes into startup failures. What a senior would add: tests that compare old and new code on many random inputs before deleting the old code (characterization tests), and moving the numbers (30,000, 8,000...) into versioned configuration if the business changes prices often.

## Interview questions

### Junior

:::interview[What is the Strategy pattern? Give a backend example.]{level=junior}
Strategy pulls a behaviour with several possible implementations out into an interface, one implementation per variant, and the object using it only holds a reference to the interface. Examples: discount rules (long stay, early bird, voucher), shipping fees by carrier, where to store files (S3 or local disk). A new variant is a new class, with no edits to the code that uses it.
:::

:::interview[What does the Open/Closed Principle mean?]{level=junior}
Code should be "open for extension, closed for modification": you add behaviour by adding code (a new class, a new bean) instead of editing code that already works. Strategy and Template Method are two common ways to get there. It isn't absolute: apply it where things actually change often.
:::

### Mid

:::interview[In Spring, how do you pick a strategy based on request data?]{level=mid}
Each strategy is a bean that declares its own key (e.g. `type()`); the service receives `List<Strategy>` through its constructor and builds a `Map` or `EnumMap` from key to bean, checking for duplicates and gaps right there. At runtime it's just `map.get(key)`. That avoids a `switch` you'd edit for every new type, and configuration mistakes surface at startup.
:::

:::interview[What goes wrong with a stateful strategy as a Spring bean?]{level=mid}
Beans are singletons by default, shared by every request and thread. A strategy holding state (a list, a counter) mixes data between requests and hits race conditions. Strategies should be stateless; if you need per-use state, create a new instance (a factory or prototype scope) or pass the state as parameters.
:::

:::interview[When do you use an enum with behaviour instead of Strategy?]{level=mid}
When the set of variants is closed, lives in the same module and has no dependencies of its own, like order states or fixed fee types. Each enum constant implements the method and the compiler makes sure all of them do. Once a variant needs injected beans (a repository, a client), has to be added from another module, or changes at runtime, switch to an interface and Strategy beans.
:::

### Senior

:::interview[How would you refactor a 300-line method full of type checks into a pattern without breaking production?]{level=senior}
First, write characterization tests that record the current behaviour over many inputs (including "wrong" behaviour the system relies on). Then split the method into small steps without changing behaviour, and move each type branch into its own implementation, one small PR per step with green tests. You can run old and new code side by side and compare results (shadowing) before deleting the old code. Never mix a refactor with a business change in the same PR.
:::

:::interview[Strategy moves the "which way?" decision somewhere. Where do you put it?]{level=senior}
Strategy removes the `if/else` from the context, but the decision still has to live somewhere. I put it in exactly one place: startup configuration (`@ConditionalOnProperty`, profiles) if the whole application uses one way; a registry looked up by request data if each request differs; an Observer if the choice follows system state (network, a feature flag). What I avoid is repeating the decision at every call site, because then the old smell has just moved.
:::

## Useful phrases for interviews

- "The smell wasn't the `if` itself; it was the same question being asked in five different methods."
- "Strategy doesn't remove the decision, it moves it to one place: a registry, a config property or an observer."
- "Each strategy declares its own key, and the registry fails at startup if a type is missing."
- "Shared strategies should be stateless, because Spring beans are singletons by default."
- "For two branches that never change, a plain if is cheaper than a strategy interface."
- "We round money once, in one place, to the currency's number of decimals."
- "Before refactoring legacy code, I pin its behaviour down with characterization tests."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
