---
title: "What is the State pattern, how does it differ from Strategy, and when is an enum + switch enough?"
level: mid
access: free
order: 530
subtopic: behavioral-patterns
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
---

## Short answer

**State**: an object **changes behavior based on its current state**; each state is a class that handles commands and **owns its transitions** (`PENDING → PAID → SHIPPED`). **Strategy** has the same structure (one interface, many implementations) but **the caller picks the algorithm**, and strategies don't know each other.

| | State | Strategy |
|---|---|---|
| Who picks the implementation | the states themselves (they move between each other) | the caller / configuration |
| Do implementations know each other? | yes, they return the next state | no |
| Changes during the object's life | constantly | usually fixed per call |

**3 points to say:**

1. State = **behavior per state + transitions owned by the states**; an invalid command is rejected in one place.
2. Same structure as Strategy, **different intent**: Strategy is **picked by the caller**, State **moves itself**.
3. Few states, few commands: an **enum + a table of valid transitions** is enough; Spring Statemachine only for genuinely complex flows.

## 1. What does the State pattern look like?

```java
sealed interface OrderState permits Pending, Paid, Shipped, Cancelled {
    default OrderState pay()    { throw new IllegalStateException("cannot pay"); }
    default OrderState ship()   { throw new IllegalStateException("cannot ship"); }
    default OrderState cancel() { throw new IllegalStateException("cannot cancel"); }
}
record Pending() implements OrderState {
    public OrderState pay()    { return new Paid(); }
    public OrderState cancel() { return new Cancelled(); }
}
record Paid() implements OrderState { public OrderState ship() { return new Shipped(); } }
record Shipped() implements OrderState {}     // every command: error
record Cancelled() implements OrderState {}
```

`Order` just holds `state` and delegates: `state = state.pay();`. Adding a state = adding a class, not editing `if`s in many places.

## 2. So how is it different from Strategy?

- Strategy: whether `ShippingFee` is GHN or GHTK is **decided by the request**; details in [Strategy pattern in Spring](/en/interview/oop-design/strategy-pattern-spring/).
- State: `Pending` **returns** `Paid`; the next state is decided by business logic inside.
- The class diagrams look identical; tell them apart by asking "**who picks the next implementation?**".

## 3. When is an enum + switch enough?

Most backends store state as a `status` column, and the logic per state is very short. Then:

```java
enum Status {
    PENDING, PAID, SHIPPED, CANCELLED;
    private static final Map<Status, Set<Status>> NEXT = Map.of(
        PENDING, Set.of(PAID, CANCELLED), PAID, Set.of(SHIPPED));
    boolean canMoveTo(Status to) { return NEXT.getOrDefault(this, Set.of()).contains(to); }
}
```

- **Enum + transition table**: a few states, and behavior differs mostly in "allowed or not".
- **State classes**: each state has **substantial behavior of its own** (different fees, emails, validation).
- **Spring Statemachine**: many states, guards, actions, events, and the machine must be persisted; heavy, most projects don't need it.

## Follow-up questions

- **How do you store it in the DB?** Store the `status` enum; on load, map enum → State object. Don't serialize State objects.
- **Two requests change the state at once?** Use optimistic locking (`@Version`) or `UPDATE ... SET status='PAID' WHERE id=? AND status='PENDING'` and check the row count.
- **What does a sealed interface buy you?** A pattern-matching `switch` over a `sealed` type is checked for exhaustiveness, so adding a state and forgetting to handle it is a compile error.
- **Trap:** "With the State pattern you don't need concurrency checks." State is only correct within one object; two instances loaded from the DB still race.
