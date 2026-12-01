---
title: "What is the Strategy pattern, and how do you pick a strategy per request in Spring?"
level: junior
access: free
order: 410
subtopic: structural-behavioral-patterns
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
---

## Short answer

**Strategy** wraps **each interchangeable algorithm** behind a common interface, so the caller **needs no `if/else` by type** (GHN vs GHTK shipping fees, discounts by voucher type). In Spring, **each strategy is a bean**, picked through a **registry by key**.

```mermaid
flowchart TD
  L["Spring injects list of Strategy"] --> R["Registry: Map by key<br/>duplicates checked at startup"]
  Q["Request: carrier GHN"] --> R
  R --> G["GHN strategy"]
  G --> F["Shipping fee"]
```

**3 points to say:**

1. Strategy = **interchangeable algorithms** behind one interface, replacing `if/else` by type.
2. Spring: **`List<Strategy>` → `Map` by key**, duplicates checked at startup; **one single place chooses**, no scattered `switch`.
3. A strategy is a singleton bean, so it must be **stateless**; for a small fixed set an **enum with methods** is enough.

## 1. Why is `if/else` by type a problem?

```java
if (carrier == GHN)        fee = weight * 2000 + 10_000;
else if (carrier == VTP)   fee = weight * 1800 + 12_000;
else if (carrier == GRAB)  fee = weight * 5000 + 5_000;   // add J&T: edit this class again
```

- Every new carrier means **opening the old class and editing it**, breaking Open/Closed.
- The class bloats, and testing one branch means building the whole class.
- With Strategy, a new carrier = **one new `@Component` class**, picked up by the registry.

## 2. How do you write a strategy registry in Spring?

```java
public interface ShippingFee { Carrier carrier(); Money calculate(Parcel p); }

@Component
class ShippingFeeRegistry {
    private final Map<Carrier, ShippingFee> byCarrier;
    ShippingFeeRegistry(List<ShippingFee> all) {
        this.byCarrier = all.stream()
            .collect(Collectors.toUnmodifiableMap(ShippingFee::carrier, s -> s));   // duplicate key: fails at startup
    }
    ShippingFee get(Carrier c) {
        var s = byCarrier.get(c);
        if (s == null) throw new UnsupportedCarrierException(c);
        return s;
    }
}
```

## 3. Where does the "which strategy" decision live?

Strategy **doesn't remove the decision**, it **moves it to a single place**:
- a registry/factory at the edge;
- configuration;
- or the data itself (the order's `carrier` column).

Everything else sees only the interface. Don't let each place `switch` to pick a strategy: that scatters it again.

## 4. What about stateful strategies in Spring beans?

- Beans are **singletons shared across all threads**.
- A strategy holding a field like `currentOrder` will **race between requests**.
- Keep strategies **stateless** and pass data as parameters; if you need state, create a new object each time (a factory) or use prototype scope.

## 5. When is an enum with methods enough?

When strategies are **few, fixed, short, and need no dependencies** (other beans):

```java
enum Rounding {
    UP { BigDecimal apply(BigDecimal x) { ... } },
    HALF_EVEN { BigDecimal apply(BigDecimal x) { ... } };
    abstract BigDecimal apply(BigDecimal x);
}
```

If you need to inject repositories/HTTP clients, or let other modules add strategies, use beans.

## Follow-up questions

- **How does a strategy differ from a lambda?** It's nearly a named lambda: for one-line logic, a `Function`/`Comparator` already is a strategy.
- **JDK examples?** A `Comparator` passed to `list.sort(...)` (the sorting algorithm is fixed, the comparison criterion is swappable), `ThreadPoolExecutor`'s `RejectedExecutionHandler`; every `Predicate` passed to `filter` is a strategy too.
- **Can you inject `Map<String, ShippingFee>` by bean name?** Yes, Spring fills the map keyed by bean name. But the key is tied to the bean name (`@Component("GHN")`) and a typo goes unnoticed; letting each strategy declare its own key, as above, is type-safe and catches duplicates at startup.
- **How do you refactor `if/else` into strategies?** Gradually, keeping characterization tests, never changing business behavior at the same time.
- **Trap:** "With Strategy there are no more `if`s." One selection point remains; the goal is that only that one remains.
