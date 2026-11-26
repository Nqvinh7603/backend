---
title: "What is the Adapter pattern, and how does it differ from Facade, Decorator and an anti-corruption layer?"
level: mid
access: pro
order: 190
tags: [adapter, structural-pattern, integration]
posts: [adapter-va-factory-pattern, clean-code-loi-boundary-va-refactor]
related: [hexagonal-ports-and-adapters, ddd-bounded-context-integration, factory-method-vs-abstract-factory]
---

## Short answer

An Adapter converts the interface of something existing (usually a third-party SDK) into the interface your code expects, like a plug converter. A Facade simplifies a complex subsystem behind a smaller interface; a Decorator keeps the same interface but adds behavior (retry, logging, caching); an anti-corruption layer (ACL) is an adapter at the model level — it translates the external system's concepts and language so they don't leak into your domain.

## Deep dive

| Pattern | Interface in/out | Purpose |
|---|---|---|
| Adapter | Different | Make things compatible |
| Facade | New, simpler | Hide complexity of many classes |
| Decorator | Same | Add behavior, stackable |
| ACL | Translates models | Protect a bounded context |

### Wrapping a vendor SDK
```java
public interface PaymentGateway {                 // our domain's language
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
Benefits: vendor types never escape the adapter; switching vendors or upgrading the SDK touches one place; the domain is tested with fakes.

### What should the adapter return on timeout?
Not "failed": the money may already have been taken. Return **UNKNOWN/PENDING**, persist it for reconciliation (query the transaction status, wait for the webhook/IPN), and retry with the same idempotency key. Clearly distinguish business errors (card declined), transient errors (5xx, retryable) and unknown outcomes.

### Learning tests
Before writing the adapter, write a few tests calling the SDK directly (sandbox) to learn how it really behaves. When upgrading the SDK, rerun them to catch behavior changes.

## Tips & follow-ups

- JDK examples: `Arrays.asList` (adapter), `InputStreamReader` (byte-to-char adapter), `BufferedInputStream` (decorator).
- In hexagonal architecture, every outbound adapter implements a port.
- Senior angle: map vendor exceptions to meaningful domain errors; put timeouts/circuit breakers in a decorator.
- **Common misconception:** "A timeout means the transaction failed." For payments, a timeout is an unknown outcome.
