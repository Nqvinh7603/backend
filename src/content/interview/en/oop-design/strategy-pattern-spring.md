---
title: "What is the Strategy pattern, and how do you pick a strategy per request in Spring?"
level: junior
access: free
order: 200
tags: [strategy, behavioral-pattern, spring]
posts: [design-pattern-qua-refactor]
related: [open-closed-principle, template-method-vs-strategy, factory-method-vs-abstract-factory]
---

## Short answer

**Strategy** wraps **interchangeable algorithms** behind a common interface so calling code **needs no `if/else` by type**. Backend examples: shipping fees per carrier (GHN, GHTK), discounts per voucher type. In Spring, **each strategy is a bean**; inject **`List<Strategy>`** into a registry, build **a `Map` by key**, and pick by request data.

## 1. How do you write a strategy registry in Spring?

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

## 2. Where does the "which strategy" decision live?

Strategy **doesn't remove the decision**, it **moves it to a single place**:
- a registry/factory at the edge;
- configuration;
- or the data itself (the order's `carrier` column).

Everything else sees only the interface. Don't let each place `switch` to pick a strategy: that scatters it again.

## 3. What about stateful strategies in Spring beans?

- Beans are **singletons shared across all threads**.
- A strategy holding a field like `currentOrder` will **race between requests**.
- Keep strategies **stateless** and pass data as parameters; if you need state, create a new object each time (a factory) or use prototype scope.

## 4. When is an enum with methods enough?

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
- **JDK examples?** `Comparator`, `ThreadPoolExecutor`'s `RejectedExecutionHandler`.
- **How do you refactor `if/else` into strategies?** Gradually, keeping characterization tests, never changing business behavior at the same time.
- **Trap:** "With Strategy there are no more `if`s." One selection point remains; the goal is that only that one remains.
