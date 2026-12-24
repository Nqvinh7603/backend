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

**Strategy** wraps **each interchangeable algorithm** behind one interface so callers need **no `if/else` on the type** (GHN or GHTK shipping fees). In Spring: **one bean per strategy**, picked through **a registry by key**.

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

## 1. Why is `if/else` on the type a problem?

Like a screwdriver with swappable bits: one handle, change the bit for the screw, no need for a whole new screwdriver.

```java
if (carrier == GHN)       fee = weight * 2000 + 10_000;
else if (carrier == VTP)  fee = weight * 1800 + 12_000;   // adding J&T edits this class again
```

Every new carrier means editing the old class; with Strategy you add one `@Component` class.

## 2. How do you write the registry in Spring?

```java
ShippingFeeRegistry(List<ShippingFee> all) {
    byCarrier = all.stream().collect(toUnmodifiableMap(ShippingFee::carrier, s -> s));   // duplicate key: fails at startup
}
ShippingFee get(Carrier c) {
    return Optional.ofNullable(byCarrier.get(c)).orElseThrow(() -> new UnsupportedCarrierException(c));
}
```

Strategy doesn't remove the decision, it **moves it to one place**; don't let every caller `switch` again.

## 3. Two common traps?

- **Stateful strategies**: a singleton bean is shared by every request; a field like `currentOrder` gets overwritten. Pass data as parameters.
- **Overdoing it**: a few small, fixed algorithms with no bean dependencies fit an **enum with methods**.

## Follow-up questions

- **Strategy vs lambda?** Almost a named lambda: a `Comparator` passed to `sort` is a strategy.
- **Can you inject `Map<String, ShippingFee>` by bean name?** Yes, but a mistyped bean name goes unnoticed; letting each strategy declare its key is safer.
- **Trap:** "With Strategy there are no more `if`s." One choice point remains; the goal is exactly one.
