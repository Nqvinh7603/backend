---
title: "What is the Strategy pattern, and how do you pick a strategy per request in Spring?"
level: junior
access: pro
order: 510
subtopic: behavioral-patterns
tags: [strategy, behavioral-pattern, spring]
posts: [design-pattern-qua-refactor]
related: [open-closed-principle, template-method-vs-strategy, factory-method-vs-abstract-factory]
quiz:
  question: "The `ShippingFeeCalculator` strategy is a singleton bean with a `currentOrder` field set on every fee calculation. What is wrong?"
  options:
    - "Nothing; each strategy serves only one carrier"
    - "The bean is shared across requests, so a strategy must be stateless"
    - "It must become an enum, since strategies cannot have fields"
    - "Spring fails at startup because the bean has state"
  answer: 1
  why: "A strategy is a singleton bean shared by all requests, so a per-request field gets overwritten between them. One strategy per carrier does not mean one request at a time."
  wrong:
    - "One carrier still has many concurrent requests; two threads overwrite `currentOrder` and price the wrong order."
    - "A strategy may have fields that never change after creation, like config or dependencies. The problem is a per-request field."
    - "Spring does not inspect bean state, so the app starts normally. The bug only shows under concurrent requests."
---

## Short answer

Strategy puts each way of calculating behind one interface, so callers don't need `if/else` on the type. In Spring each strategy is a bean, and a registry picks the bean by key.

```mermaid
flowchart TD
  L["Spring injects list of Strategy"] --> R["Registry: Map by key<br/>duplicates checked at startup"]
  Q["Request: carrier GHN"] --> R
  R --> G["GHN strategy"]
  G --> F["Shipping fee"]
```

**3 points to say:**

1. A new type is a new bean.
2. Strategies are chosen in one place only.
3. Strategies are singletons, so stateless.

## 1. Move each carrier's shipping formula into its own class

A 3 kg parcel costs 16,000 VND with GHN and 17,400 VND with Viettel Post (VTP). The code works it out like this:

```java
if (carrier == GHN)       fee = weight * 2000 + 10_000;
else if (carrier == VTP)  fee = weight * 1800 + 12_000;   // adding J&T edits this class again
```

Sign with J&T and you add a branch, then retest GHN and VTP because they share the method. Make each carrier its own `@Component` class implementing `ShippingFee`, and J&T is one new file that leaves the old formulas alone.

## 2. A registry collects the Strategy beans by carrier

Spring can inject a list of every bean of one type, so the registry only has to put them in a `Map`:

```java
ShippingFeeRegistry(List<ShippingFee> all) {
    byCarrier = all.stream().collect(toUnmodifiableMap(ShippingFee::carrier, s -> s));   // duplicate key: fails at startup
}
ShippingFee get(Carrier c) {
    return Optional.ofNullable(byCarrier.get(c)).orElseThrow(() -> new UnsupportedCarrierException(c));
}
```

Something still has to choose the carrier, but now that happens in one place. Code that needs a fee calls `registry.get(carrier)` instead of writing another `switch`.

## 3. A `currentOrder` field in a Strategy bean causes a race condition

A strategy bean is a singleton shared by every request. Request A sets `currentOrder`, request B overwrites it, and A calculates the fee for B's order. Pass the order as a parameter and the bug is gone. Fields that never change after creation, such as config, are fine.

If you only have a few short formulas that rarely change and need no other beans, an enum with a method will do, with no registry.

## Follow-up questions

- **How does Strategy differ from a lambda?** A lambda is a short way to write one: the `Comparator` you pass to `sort` is a strategy.
- **Can you inject `Map<String, ShippingFee>` by bean name?** Yes, but the keys are strings, so a typo only shows at runtime. Letting each strategy declare its `carrier()` is safer.
- **Trap:** Claim that Strategy removes every `if` and you'll be asked who picks the strategy. One place still has to choose, and here it's the registry.
