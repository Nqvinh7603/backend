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

Strategy encapsulates interchangeable algorithms behind a common interface so calling code needs no `if/else` on a type. Backend examples: shipping fees per carrier, discounts per voucher type. In Spring each strategy is a bean; inject a `List<Strategy>` into a registry, build a `Map` by key, and pick based on request data.

## Deep dive

```java
public interface ShippingFee { Carrier carrier(); Money calculate(Parcel p); }

@Component
class ShippingFeeRegistry {
    private final Map<Carrier, ShippingFee> byCarrier;
    ShippingFeeRegistry(List<ShippingFee> all) {
        this.byCarrier = all.stream()
            .collect(Collectors.toUnmodifiableMap(ShippingFee::carrier, s -> s)); // duplicate key -> fails at startup
    }
    ShippingFee get(Carrier c) {
        var s = byCarrier.get(c);
        if (s == null) throw new UnsupportedCarrierException(c);
        return s;
    }
}
```

### Where does the "which strategy" decision go?
Strategy doesn't remove the decision, it **moves** it to a single place: a registry/factory at the edge, configuration, or the data itself (the order's `carrier` column). The rest of the code only sees the interface. Don't let every caller `switch` to choose a strategy — that scatters it again.

### Stateful strategies as Spring beans
Beans are singletons shared by all threads. A strategy holding a field like `currentOrder` races between requests. Keep strategies stateless and pass data through parameters; if you need state, create a new object each time (factory) or use prototype scope.

### When an enum with methods is enough
When the set is small and fixed, logic is short, and no dependencies (other beans) are needed:
```java
enum Rounding { UP { BigDecimal apply(BigDecimal x) { ... } }, HALF_EVEN { ... }; abstract BigDecimal apply(BigDecimal x); }
```
If it needs repositories/HTTP clients or other modules must add cases, use beans.

## Tips & follow-ups

- A strategy is roughly a named lambda: for one-line logic, `Function`/`Comparator` already is the strategy.
- JDK examples: `Comparator`, `ThreadPoolExecutor`'s `RejectedExecutionHandler`.
- Senior angle: refactor `if/else` into strategies incrementally, guarded by characterization tests, without changing business rules at the same time.
- **Common misconception:** "With Strategy there are no more `if`s." There's still one place that chooses; the goal is that it's the only one.
