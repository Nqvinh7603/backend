---
title: "Design patterns through refactoring: Strategy"
description: "Adding a Wi-Fi-only sync mode means editing four methods, and last time one was missed and data went over the customer's 4G. We pull the sync method out with Strategy, look at who does the choosing, and see when if/else is still better."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [strategy-pattern, open-closed-principle, functional-interface, refactoring]
---

> **Design patterns through refactoring** series: **1. Strategy** · [2. Template Method and composition](/en/posts/template-method-va-composition) · [3. Observer and Spring events](/en/posts/observer-pattern-va-spring-event) · [4. Adapter and Factory](/en/posts/adapter-va-factory-pattern)

:::summary
When several methods ask the same question, such as online or offline, turn each way of doing the work into an object and let one place choose. That is Strategy. The question is still there, but now it gets asked exactly once. For two or three short branches that rarely change, stay with `if/else`.
:::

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
public ShippingCalculator(List<FeeStrategy> all) {
  this.strategies = all.stream().collect(
      Collectors.toUnmodifiableMap(
          FeeStrategy::carrier, s -> s));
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

A data sync component has an `online` flag, and `if (online)` appears in `sync()`, `retry()`, `conflict()` and `progress()`. Last time a mode was added, whoever did it remembered three places and forgot `retry()`. Data went out over 4G and the customer paid for the traffic. Now there's a request for a "Wi-Fi only" mode.

One `if` is nothing to worry about. Four methods asking the same question is, because every new mode comes with four chances to forget.

## Stop asking, just call

Give each way of syncing its own class behind one interface. `DataSyncManager` holds a single object and calls it. The example below is cut down to `sync()`; the other three methods work the same way.

```java
interface SyncStrategy { void sync(String data); }

final class CloudSync implements SyncStrategy {
    public void sync(String data) { System.out.println("upload to cloud: " + data); }
}

final class DataSyncManager {
    private volatile SyncStrategy strategy;               // the context: one reference
    DataSyncManager(SyncStrategy s) { this.strategy = s; }
    void use(SyncStrategy s) { this.strategy = s; }
    void sync(String data) { strategy.sync(data); }
}

var manager = new DataSyncManager(new CloudSync());
manager.sync("prefs");                                     // upload to cloud: prefs
manager.use(data -> System.out.println("dry-run: " + data));  // a lambda is a strategy too
manager.sync("logs");                                      // dry-run: logs

// Composite: combine strategies, no class hierarchy needed
DiscountPolicy best = (subtotal, nights) -> longStay.discount(subtotal, nights).max(promo.discount(subtotal, nights));
```

That's Strategy. The Wi-Fi mode is now a new class, and `CloudSync`, which works, stays closed. Since the interface has a single method you can also pass a lambda, as in the `dry-run` line. The last line combines two discount policies into one that takes the higher amount, without another class. Long rules that deserve a name and tests of their own should still be classes.

The `strategy` field is `volatile` because the network state usually changes on another thread. Without it, the syncing thread may go on using the old strategy.

Before deleting the old `if`s, run both versions on the same inputs and compare. Splitting the branches and writing that comparison test is work you can give to an AI.

## Where the question went

`if (online)` hasn't disappeared. Someone still has to decide which one to use, and the gain is that there is now one place where it happens. For this component it's the code that listens to the network: when the network changes it calls `use(...)`, built with [Observer](https://steelreed.com/en/posts/observer-pattern-va-spring-event/). If the choice is fixed for the whole server, make it at startup with `@ConditionalOnProperty`.

On a backend the most common case is a different choice per request, such as a shipping fee that depends on the carrier. Spring collects every `FeeStrategy` bean for you, and you sort them into an `EnumMap` by carrier:

```java
ShippingCalculator(List<FeeStrategy> all) {
    all.forEach(s -> {
        if (strategies.put(s.carrier(), s) != null) throw new IllegalStateException("duplicate " + s.carrier());
    });
    for (Carrier c : Carrier.values())
        if (!strategies.containsKey(c)) throw new IllegalStateException("missing " + c);
}
```

Declare a carrier twice or forget one and the app won't start, which is far better than an order failing in the middle of the night.

By default a Spring bean is a single object for the whole app, shared by every request. So a strategy shouldn't keep user data in its fields; whatever it needs comes in as a parameter. The first exercise shows what happens when you forget.

## When you don't need Strategy

```mermaid
flowchart TD
  SM["Smell: the same question repeated"] --> Q{"Set of options?"}
  Q -->|"2–3 branches that never change"| IF["if/else"]
  Q -->|"closed set"| EN["Enum with methods"]
  Q -->|"open set / own dependencies"| ST["Strategy"]
  ST --> SP["Spring: List → Map, checked at startup"]
```

If there are two or three short branches in one place that don't change from one year to the next, leave the `if`. If the set of choices is closed, like order states, an enum with an abstract method is tidier: everything is in one file, and the compiler makes every constant implement it. An enum gives up when a branch needs something injected, so once one of them needs its own HTTP client or API key, move to Strategy.

I usually wait until someone adds the same kind of branch a second or third time. Split early and you tend to guess the wrong line. An interface with exactly one implementation, added "so we can extend it later", is just one more jump for the reader.

## Exercises

### Exercise 1: Review the AI's `LocalSync`

An AI made `LocalSync` a `@Component` and injected it into `DataSyncManager` for every user, noting "proper Strategy, easy to test". User A sees user B's data in the offline queue, and now and then there's an `ArrayIndexOutOfBoundsException` from nowhere obvious. Find the bugs and fix them.

```java
@Component
final class LocalSync implements SyncStrategy {
    private final List<String> pending = new ArrayList<>();
    public void sync(String data) { pending.add(data); }
}
```

::::deep[Solution 1]
There is one `LocalSync` object for the whole app, so A's and B's `pending` are the same list. `ArrayList` also isn't safe when several threads write: requests calling `add` at the same moment corrupt the array inside it, which produces the `ArrayIndexOutOfBoundsException`.

Fix: the strategy keeps nothing in its fields. Queues are separate per user and live somewhere durable, such as a `pending_sync(user_id, payload)` table or storage on the device. The method becomes `sync(userId, data)` and writes to that user's queue.
::::

### Exercise 2: Choose between an enum and Strategy

Shipping has three carriers: express 30,000 VND + 8,000/kg; economy 15,000 VND + 500/km, free from 500,000 VND; pickup is free. Next year 4 more carriers are planned, each with its own quoting API. The AI offers (A) an enum `Carrier` with an abstract method `fee(Parcel)`; (B) a `FeeStrategy` interface with a Spring registry. Which do you pick, and what would change your mind?

::::deep[Solution 2]
Pick B. The new carriers need their own HTTP clients and API keys, which can't be injected into an enum, and the list will keep growing. The registry checks for duplicates and gaps at startup, and a new carrier is a new bean.

Pick A if the carriers are fixed and the fees are only formulas. The compiler makes every constant implement the method, the code sits in one file, and there's no need for Spring.

Either way, round money in one place (`setScale(0, HALF_UP)` for VND) and test against the old function.
::::

## Useful phrases for interviews

- "The smell wasn't the `if` itself; it was the same question being asked in five different methods."
- "Strategy doesn't remove the decision, it moves it to one place: a registry, a config property or an observer."
- "Each strategy declares its own key, and the registry fails at startup if a type is missing."
- "Shared strategies should be stateless, because Spring beans are singletons by default."
- "For two branches that never change, a plain if is cheaper than a strategy interface."
- "We round money once, in one place, to the currency's number of decimals."
- "Before refactoring legacy code, I pin its behaviour down with characterization tests."
