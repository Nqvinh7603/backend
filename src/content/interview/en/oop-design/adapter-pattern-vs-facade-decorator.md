---
title: "What is the Adapter pattern, and how does it differ from Facade, Decorator and an anti-corruption layer?"
level: mid
access: pro
order: 420
subtopic: structural-patterns
tags: [adapter, structural-pattern, integration]
posts: [adapter-va-factory-pattern, clean-code-loi-boundary-va-refactor]
related: [hexagonal-ports-and-adapters, ddd-bounded-context-integration, factory-method-vs-abstract-factory, proxy-vs-decorator-pattern]
quiz:
  question: "An adapter calls a payment gateway API and times out. Which payment result should the adapter return?"
  options:
    - "FAILED, so the client can retry the payment right away"
    - "UNKNOWN, then reconcile the transaction status before deciding"
    - "SUCCESS, because timeouts usually happen after the gateway charged"
    - "Throw the vendor SDK exception straight up to the business layer"
  answer: 1
  why: "A timeout does not tell you whether the gateway charged, so it is UNKNOWN and needs reconciliation. Treating it as FAILED and retrying can charge the customer twice."
  wrong:
    - "The gateway may already have charged; reporting FAILED and retrying at once can charge the customer twice."
    - "A timeout also happens when the request never reached the gateway; SUCCESS could ship goods without payment."
    - "The adapter exists to hide the vendor SDK; leaking its exception ties business code to the vendor."
---

## Short answer

An **Adapter** turns the interface of something existing (often an outside SDK) into the **interface your code needs**. A **Facade** simplifies a group of classes; a **Decorator** keeps the interface and **adds behaviour**.

```mermaid
flowchart TD
  D["Business code"] -->|"calls its own interface"| P["Domain port"]
  P --> R["Decorator: retry, log"]
  R --> A["Adapter"]
  A -->|"translates types, exceptions"| S["Vendor SDK"]
```

**3 points to say:**

1. Adapter changes the interface, Decorator adds behaviour.
2. Vendor types never leak out of the adapter.
3. A payment timeout is UNKNOWN, not a failure.

## 1. How do the four differ?

An adapter is like a **travel plug adapter**: the plug stays the same, it just fits the socket.

| Pattern | Interface in/out | Purpose |
|---|---|---|
| Adapter | different | make it compatible |
| Facade | new, simpler | hide many complex classes |
| Decorator | the same | add retry, logging, caching |
| ACL (anti-corruption layer) | translates the model | keep outside concepts out |

## 2. How do you wrap a vendor SDK?

```java
class StripeGatewayAdapter implements PaymentGateway {   // your own interface
    public ChargeResult charge(OrderId id, Money amount) {
        try { return ChargeResult.approved(stripe.create(toParams(id, amount)).getId()); }
        catch (CardException e) { return ChargeResult.declined(e.getDeclineCode()); }
        catch (ApiConnectionException e) { return ChargeResult.unknown(id); }
    }
}
```

Switching vendor or upgrading the SDK changes only this class.

## 3. What does the adapter return on a timeout?

Not "failed": the money may already be taken.
- Return **UNKNOWN**, then reconcile: query the transaction status or wait for the webhook.
- Retry with the **same idempotency key** (a key that prevents doing it twice).
- Put timeouts and the circuit breaker in a **decorator** around the adapter.

## Follow-up questions

- **Examples in the JDK?** `InputStreamReader` is an adapter (bytes to chars), `BufferedInputStream` a decorator.
- **Object adapter or class adapter?** Almost always an object adapter: hold the SDK as a field instead of `extends`.
- **Trap:** "A timeout means the payment failed." For payments a timeout means the result is unknown.
