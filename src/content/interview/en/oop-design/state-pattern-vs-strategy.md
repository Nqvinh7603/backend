---
title: "What is the State pattern, how does it differ from Strategy, and when is an enum + switch enough?"
level: mid
access: pro
order: 530
subtopic: behavioral-patterns
tier: extended
tags: [state, strategy, behavioral-pattern, state-machine]
posts: []
related: [strategy-pattern-spring, template-method-vs-strategy, open-closed-principle]
quiz:
  question: "A `SHIPPED` order receives `cancel()`. With the State pattern, who decides whether it can be cancelled and what the next state is?"
  options:
    - "The service calling `cancel()` picks the new state object and sets it"
    - "Spring picks the matching state bean based on the `status` column"
    - "The controller checks `status` with a `switch` before calling the service"
    - "The `Shipped` state object: it rejects the call or returns the next state"
  answer: 3
  why: "In State, each state knows its own behavior and transitions; the order just delegates. Letting the caller pick the implementation is Strategy, and a `switch` in the controller is scattered branching."
  wrong:
    - "Letting the caller pick the implementation is Strategy. In State, the current state decides the transition itself."
    - "Spring has no mechanism that picks a bean from a column value; transition rules live in your own code."
    - "A `switch` on `status` in the controller is exactly the scattered branching State exists to replace."
---

## Short answer

State: an object changes behavior with its current state, and each state is a class that decides the next transition itself. Strategy has the same structure, but the caller picks the algorithm.

| | State | Strategy |
|---|---|---|
| Who picks the implementation | the states themselves (they move between each other) | the caller / configuration |
| Do implementations know each other? | yes, they return the next state | no |
| Changes during the object's life | constantly | usually fixed per call |

**3 points to say:**

1. States decide their own transitions.
2. The caller picks a Strategy.
3. With few states, an enum is enough.

## 1. Each order state is a class with its own `cancel()`

The customer clicks cancel, and `Order` runs `state = state.cancel();` without checking `status`. A `Pending` order gets `Cancelled` back. For a `Shipped` order, `cancel()` throws and the state stays as it was.

```java
sealed interface OrderState permits Pending, Paid, Shipped, Cancelled {
    default OrderState cancel() { throw new IllegalStateException("cannot cancel"); }
}
record Pending() implements OrderState { public OrderState cancel() { return new Cancelled(); } }
record Shipped() implements OrderState {}   // cancel(): throws
```

## 2. The request picks a Strategy, a State returns the next one

The class diagrams are nearly identical, so look at who picks the implementation. When the customer chooses GHN or GHTK shipping, the request decides how the fee is calculated, and the GHN class doesn't need to know GHTK exists. That is the [Strategy pattern in Spring](https://steelreed.com/en/interview/oop-design/strategy-pattern-spring/). In State, `Pending` itself returns `Cancelled`.

## 3. An enum with a transition table is enough for allowed-or-not checks

```java
enum Status { PENDING, PAID, SHIPPED, CANCELLED;
    private static final Map<Status, Set<Status>> NEXT = Map.of(PENDING, Set.of(PAID, CANCELLED), PAID, Set.of(SHIPPED));
    boolean canMoveTo(Status to) { return NEXT.getOrDefault(this, Set.of()).contains(to); } }
```

For a few states that differ only in which moves are allowed, choose the enum: the rules sit in one place and are easy to test. If they also differ by a line or two of handling, a `switch` on the enum is still fine. Once each state has its own fees, notifications and cancellation logic, split them into State classes.

## Follow-up questions

- **How is it stored in the DB?** Store the `status` enum; on load, map it to a State object.
- **Two requests changing state at once?** `UPDATE ... WHERE id=? AND status='PENDING'` and check the row count, or `@Version`.
- **Trap:** The State pattern doesn't handle concurrency. Two requests load the same order as two objects, both see `Pending`, and both go through.
