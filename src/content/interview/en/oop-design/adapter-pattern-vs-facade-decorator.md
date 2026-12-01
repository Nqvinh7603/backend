---
title: "What is the Adapter pattern, and how does it differ from Facade, Decorator and an anti-corruption layer?"
level: mid
access: pro
order: 430
subtopic: structural-behavioral-patterns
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
---

## Short answer

An **Adapter** converts the interface of something existing (usually a third-party SDK) into **the interface your code expects**; a **Facade** simplifies a subsystem, a **Decorator** keeps the interface and **adds behavior**. An **ACL** is an adapter at the **model level**.

```mermaid
flowchart TD
  D["Business code"] -->|"calls its own interface"| P["Domain port"]
  P --> R["Decorator: retry, log"]
  R --> A["Adapter"]
  A -->|"translates types, exceptions"| S["Vendor SDK"]
```

**3 points to say:**

1. Adapter **changes the interface**; Facade **simplifies**; Decorator **same interface, extra behavior** (retry, logging, caching).
2. An **ACL** translates the outside system's concepts too; **vendor types never leak** past the adapter, and exceptions map to domain errors.
3. A payment **timeout = UNKNOWN**, not a failure; timeouts and circuit breakers live in a **decorator** around the adapter.

## 1. How do the four differ?

| Pattern | Interface in/out | Purpose |
|---|---|---|
| Adapter | different | make things compatible |
| Facade | new, simpler | hide the complexity of many classes |
| Decorator | the same | add behavior, stackable |
| ACL | translates the model | protect a bounded context |

## 2. How do you wrap a vendor SDK?

```java
public interface PaymentGateway {                 // your domain's language
    ChargeResult charge(OrderId id, Money amount, IdempotencyKey key);
}
class StripeGatewayAdapter implements PaymentGateway {
    public ChargeResult charge(OrderId id, Money amount, IdempotencyKey key) {
        try {
            var pi = stripe.paymentIntents().create(toParams(id, amount), opts(key));
            return ChargeResult.approved(pi.getId());
        } catch (CardException e) { return ChargeResult.declined(e.getDeclineCode()); }
          catch (ApiConnectionException e) { return ChargeResult.unknown(id); }
    }
}
```

- **Vendor types** never leave the adapter.
- **Switching vendors or upgrading the SDK**: one place to change.
- **Testing the domain** with a fake.

## 3. What does the adapter return on a timeout?

**Not "failed"**: the money may already have been taken.
- Return **UNKNOWN/PENDING** and record it for reconciliation (query the transaction status, wait for the webhook/IPN).
- **Retry with the same idempotency key**.
- Distinguish three cases: **business errors** (card declined), **transient errors** (5xx, retryable), **unknown outcome**.

## 4. What is a learning test?

Before writing the adapter, write a few tests that **call the SDK directly** (sandbox) to learn how it really behaves. When you upgrade the SDK, rerun them to catch behavior changes.

## Follow-up questions

- **JDK and Spring examples?** `Arrays.asList` (adapter), `InputStreamReader` (byte-to-char adapter), `BufferedInputStream` (decorator); Spring MVC's `HandlerAdapter` lets `DispatcherServlet` call every kind of controller the same way.
- **Does an adapter violate Open/Closed?** No. A new vendor = a new adapter, business code unchanged. If the vendor changes its API you must edit the adapter, but the change **stops at one class** instead of spreading through the system; that's exactly what OCP is after.
- **Object adapter or class adapter?** Almost always an object adapter (hold the SDK as a field, composition); a class adapter (`extends` the vendor class) leaks vendor methods and uses up the single inheritance slot.
- **How does it relate to hexagonal architecture?** Every outbound adapter implements a port.
- **Where do timeouts/circuit breakers go?** In a decorator around the adapter.
- **Trap:** "A timeout means the transaction failed." For payments, a timeout is an unknown outcome.
