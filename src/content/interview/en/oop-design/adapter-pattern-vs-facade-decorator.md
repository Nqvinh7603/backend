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

An Adapter turns an outside SDK's interface into the one your code needs. A Facade hides several classes behind a simpler interface. A Decorator keeps the interface and adds behaviour.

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
3. A payment timeout is UNKNOWN; don't call it failed yet.

## 1. The adapter translates Stripe's results and exceptions

A customer's card is declined and the SDK throws `CardException`. The ordering code has no need to know that class; it only needs a `ChargeResult` that says declined. The adapter does the translation:

```java
class StripeGatewayAdapter implements PaymentGateway {   // your own interface
    public ChargeResult charge(OrderId id, Money amount) {
        try { return ChargeResult.approved(stripe.create(toParams(id, amount)).getId()); }
        catch (CardException e) { return ChargeResult.declined(e.getDeclineCode()); }
        catch (ApiConnectionException e) { return ChargeResult.unknown(id); }
    }
}
```

`PaymentGateway` is an interface your own code defines. Switching vendor or upgrading the SDK changes only this class.

## 2. How Facade, Decorator and an anti-corruption layer differ from Adapter

Compare the interface before and after wrapping. An Adapter changes it into the one the caller needs. A Facade offers a new, simpler one so the caller doesn't deal with many classes. A Decorator keeps it the same, so you can add retries, logging or caching without touching the caller.

An anti-corruption layer (ACL) is broader than all three: it translates the whole model so the other system's concepts stay out of your domain, and it usually contains several adapters. If only method names and types differ, one adapter is enough.

## 3. A payment timeout returns UNKNOWN, then gets reconciled

When the connection drops midway, nobody knows whether the gateway took the money. Report a failure now and the customer pays again, possibly getting charged twice.

The adapter returns UNKNOWN, then the system queries the transaction status or waits for the webhook. If you resend, use the same idempotency key so the gateway recognizes the same payment. Retries and the circuit breaker belong in a decorator around the adapter.

## Follow-up questions

- **Examples in the JDK?** `InputStreamReader` is an adapter (bytes to chars), `BufferedInputStream` a decorator.
- **Object adapter or class adapter?** Almost always an object adapter: hold the SDK as a field instead of `extends`.
- **Trap:** Letting `CardException` travel up to business code defeats the adapter: a vendor change then means editing every place that catches it.
