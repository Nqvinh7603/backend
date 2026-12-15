---
title: "Design patterns through refactoring: Strategy"
description: "Learn Strategy by refactoring a data-sync class full of if/else: the starting smell, extracting the interface step by step, strategies as lambdas and functional interfaces, picking a strategy in Spring with a registry, and the traps around state, thread safety and rounding money."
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
```mermaid
flowchart TD
  SM["Smell: the same question repeated"] --> Q{"Set of options?"}
  Q -->|"2–3 branches that never change"| IF["if/else"]
  Q -->|"closed set"| EN["Enum with methods"]
  Q -->|"open set / own dependencies"| ST["Strategy"]
  ST --> SP["Spring: List → Map, checked at startup"]
```

- The Strategy smell: **the same question** (`online?`, which type?) asked again in several methods.
- Strategy = pull "how to do it" into an interface, one class per way; the context holds a single reference.
- Strategy only **moves** the branching: the decision lives in one place (config, a registry, an Observer).
- A one-method interface is a functional interface: lambdas are strategies and compose (composite).
- A stateful strategy as a shared singleton bean mixes users' data.

**Read on if:** your code has the same `if (mode == ...)` in three or more methods, or you're about to review a "Strategy" an AI created.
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

## 1. The problem

A data sync component has an `online` flag, and the same `if (online)` appears in `sync()`, `retry()`, `conflict()`, `progress()`. Adding a "Wi-Fi only" mode means editing all four running methods; last time `retry()` was missed and data went over the customer's 4G.

## 2. Key idea

Patterns aren't something you "apply" up front: they show up **after** a specific smell, as the shared name for a fix. **Strategy** pulls "how to do it" into an interface with one class per way; the context holds one reference and just calls it. A new variant is a new class, no edits to old code (Open/Closed). But Strategy only **moves** the branching: something still decides which strategy to use, at startup (`@ConditionalOnProperty`), per request (a registry looked up by key), or on state changes (Observer).

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `if/else`, `switch` | 2–3 short branches, rarely changing, in one place | the same question repeats across methods |
| Enum with abstract methods | a **closed** set in one module (order states) | variants need their own dependencies |
| Strategy | an **open** set, own dependencies, swapped at runtime, needs mocking | no smell yet: a one-implementation interface is over-engineering |
| A lambda as strategy | short, stateless rules (discounts, sorting) | long rules that deserve a name and their own tests |

Wait for the second or third change of the same kind (rule of three) before extracting.

## 3. In Java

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

Other languages: Go uses implicit interfaces or function types (`type Pricing func(Order) Money`); TypeScript passes functions or objects with methods.

::::deep[Strategy in Spring: a registry checked at startup]
Each strategy is a bean that declares its key; inject `List<FeeStrategy>`, build an `EnumMap`, and throw on duplicates or gaps so the app refuses to start with bad config.

```java
ShippingCalculator(List<FeeStrategy> all) {
    all.forEach(s -> {
        if (strategies.put(s.carrier(), s) != null) throw new IllegalStateException("duplicate " + s.carrier());
    });
    for (Carrier c : Carrier.values())
        if (!strategies.containsKey(c)) throw new IllegalStateException("missing " + c);
}
```

Strategies shared across requests must be **stateless**. Per-user state goes in through parameters, or a new strategy per session.
::::

## 4. Working with AI

**Hand to AI:** splitting an `if/else` into strategies, tests comparing old and new results over many inputs, a Spring registry checking duplicates and gaps.

**Check yourself in AI-written code:**

- [ ] There's a real smell: the same question in several places, or a set of variants that will keep growing.
- [ ] The choice of strategy lives in exactly one place.
- [ ] Strategies that are singleton beans hold no per-user state.
- [ ] The registry fails at startup on missing or duplicate keys.
- [ ] There's a test comparing results with the old code before the old code is deleted.

## 5. Exercises

### Exercise 1: Review the AI's `LocalSync`

The AI made `LocalSync` a `@Component` injected into `DataSyncManager` for every user, saying "proper Strategy, easy to test". User A sees user B's data in the offline queue, and there are occasional `ArrayIndexOutOfBoundsException`s with no clear source. Find the bugs and fix them.

```java
@Component
final class LocalSync implements SyncStrategy {
    private final List<String> pending = new ArrayList<>();
    public void sync(String data) { pending.add(data); }
}
```

::::deep[Solution 1]
- A singleton bean shared by every user: A's and B's `pending` are the same list.
- `ArrayList` isn't thread-safe; concurrent `add`s corrupt its internal array, producing `ArrayIndexOutOfBoundsException`.
- Fix: a stateless strategy, with queues split per user in durable storage (a `pending_sync(user_id, payload)` table, or on-device storage). The strategy is only "how": `sync(userId, data)` writes to the right user's queue.
::::

### Exercise 2: Choose between an enum and Strategy

Shipping has three carriers: express 30,000 VND + 8,000/kg; economy 15,000 VND + 500/km, free from 500,000 VND; pickup free. Next year 4 more carriers are planned, each calling its own quoting API. The AI offers (A) an enum `Carrier` with an abstract `fee(Parcel)`; (B) a `FeeStrategy` interface + a Spring registry. Pick one, give the reason and when the choice flips.

::::deep[Solution 2]
Pick **B**. New carriers need their own dependencies (HTTP clients, API keys), which an enum can't inject, and the set of carriers is **open**. The registry checks duplicates and gaps at startup, and a new carrier is just a new bean.

Pick **A** if the carriers are fixed and fees are pure formulas: the compiler forces every constant to implement the method, the code sits in one file, no Spring needed. Either way, round money in one place (`setScale(0, HALF_UP)` for VND) and test against the old function.
::::

## Summary

- The Strategy smell: the same question repeated across methods.
- Strategy pulls the "how" into an interface; the context holds one reference.
- Strategy moves the branching to one place; it doesn't remove it.
- `if/else` for a few fixed branches, enums for closed sets, Strategy for open sets.
- Shared strategies must be stateless; registries check at startup.

Further reading: [Template Method and composition](/en/posts/template-method-va-composition).

## Useful phrases for interviews

- "The smell wasn't the `if` itself; it was the same question being asked in five different methods."
- "Strategy doesn't remove the decision, it moves it to one place: a registry, a config property or an observer."
- "Each strategy declares its own key, and the registry fails at startup if a type is missing."
- "Shared strategies should be stateless, because Spring beans are singletons by default."
- "For two branches that never change, a plain if is cheaper than a strategy interface."
- "We round money once, in one place, to the currency's number of decimals."
- "Before refactoring legacy code, I pin its behaviour down with characterization tests."
