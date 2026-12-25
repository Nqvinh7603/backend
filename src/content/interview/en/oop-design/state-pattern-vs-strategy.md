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

**State**: an object **changes behaviour with its current state**; each state is a class that **decides the next transition itself** (`PENDING → PAID → SHIPPED`). **Strategy** has the same structure but **the caller picks the algorithm**.

| | State | Strategy |
|---|---|---|
| Who picks the implementation | the states themselves (they move between each other) | the caller / configuration |
| Do implementations know each other? | yes, they return the next state | no |
| Changes during the object's life | constantly | usually fixed per call |

**3 points to say:**

1. States decide their own transitions.
2. The caller picks a Strategy.
3. With few states, an enum is enough.

## 1. What does the State pattern look like?

Like a traffic light: red knows green comes next, nobody has to ask an `if`.

```java
sealed interface OrderState permits Pending, Paid, Shipped, Cancelled {
    default OrderState cancel() { throw new IllegalStateException("cannot cancel"); }
}
record Pending() implements OrderState { public OrderState cancel() { return new Cancelled(); } }
record Shipped() implements OrderState {}   // cancel(): throws
```

`Order` just holds `state` and delegates: `state = state.cancel();`. For a `SHIPPED` order, `Shipped` itself refuses.

## 2. How does it differ from Strategy?

- Strategy: GHN or GHTK shipping fees are **chosen by the request**; see [Strategy pattern in Spring](https://steelreed.com/en/interview/oop-design/strategy-pattern-spring/).
- State: `Pending` **returns** the next state; the logic inside decides.
- The class diagrams are identical; ask "**who picks the next implementation?**".

## 3. When is an enum + switch enough?

```java
enum Status { PENDING, PAID, SHIPPED, CANCELLED;
    private static final Map<Status, Set<Status>> NEXT = Map.of(PENDING, Set.of(PAID, CANCELLED), PAID, Set.of(SHIPPED));
    boolean canMoveTo(Status to) { return NEXT.getOrDefault(this, Set.of()).contains(to); } }
```

- **Enum + transition table**: a few states that differ mostly in "allowed or not".
- **State classes**: each state has substantial behaviour of its own.

## Follow-up questions

- **How is it stored in the DB?** Store the `status` enum; on load, map it to a State object.
- **Two requests changing state at once?** `UPDATE ... WHERE id=? AND status='PENDING'` and check the row count, or `@Version`.
- **Trap:** "With the State pattern you don't need to worry about concurrency." Two instances loaded from the DB can still race.
