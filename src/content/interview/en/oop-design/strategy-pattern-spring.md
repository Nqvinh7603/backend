---
title: "What is the Strategy pattern, and how do you pick a strategy per request in Spring?"
level: junior
access: free
order: 410
subtopic: structural-behavioral-patterns
tags: [strategy, behavioral-pattern, spring]
posts: [design-pattern-qua-refactor]
related: [open-closed-principle, template-method-vs-strategy, factory-method-vs-abstract-factory]
---

## Short answer

**Strategy** wraps **interchangeable algorithms** behind a common interface so calling code **needs no `if/else` by type**. Backend examples: shipping fees per carrier (GHN, GHTK), discounts per voucher type. In Spring, **each strategy is a bean**; inject **`List<Strategy>`** into a registry, build **a `Map` by key**, and pick by request data.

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

## Summary

- Strategy = interchangeable algorithms behind one interface.
- Spring: `List<Strategy>` → a `Map` by key, duplicates validated at startup.
- One single selection point; no scattered `switch`es.
- Stateless strategies; small fixed sets can be an enum.

## Follow-up questions

- **How does a strategy differ from a lambda?** It's nearly a named lambda: for one-line logic, a `Function`/`Comparator` already is a strategy.
- **JDK examples?** A `Comparator` passed to `list.sort(...)` (the sorting algorithm is fixed, the comparison criterion is swappable), `ThreadPoolExecutor`'s `RejectedExecutionHandler`; every `Predicate` passed to `filter` is a strategy too.
- **Can you inject `Map<String, ShippingFee>` by bean name?** Yes, Spring fills the map keyed by bean name. But the key is tied to the bean name (`@Component("GHN")`) and a typo goes unnoticed; letting each strategy declare its own key, as above, is type-safe and catches duplicates at startup.
- **How do you refactor `if/else` into strategies?** Gradually, keeping characterization tests, never changing business behavior at the same time.
- **Trap:** "With Strategy there are no more `if`s." One selection point remains; the goal is that only that one remains.
