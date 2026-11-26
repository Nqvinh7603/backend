---
title: "How do you integrate a third-party API so the provider is swappable and CI-testable?"
level: mid
access: pro
order: 130
tags: [integration, anti-corruption-layer, testing]
posts: [tich-hop-api-ben-thu-ba, thanh-toan-ipn-muon-va-doi-soat]
related: [webhook-handler-security-ordering, payment-ipn-vs-return-url, circuit-breaker-bulkhead-cascading-failure]
---

## Short answer

Wrap the provider behind your own interface (an anti-corruption layer) so its status codes, DTOs, money units and signing scheme don't leak into business code; switching or adding a provider means adding an adapter. Business tests use a fake of the interface, adapter tests use WireMock, and the real sandbox is for smoke tests only, never a CI blocker. When choosing a provider, score explicit criteria and record it in an ADR.

## Deep dive

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
    CallbackResult verifyCallback(Map<String, String> raw);
}
class VnpayGateway implements PaymentGateway { /* sign, convert units, map codes */ }
```

Unknown codes map to `UNKNOWN` with an alert, never misread as success. The payment attempt table is provider-agnostic; don't store card data (redirect or hosted fields keep you out of PCI DSS scope).

### Testing without the sandbox

- Unit-test signing with a fixed sample parameter set and signature.
- Integration tests with Testcontainers (real DB): sign callbacks yourself with a test key and call the endpoint directly; one BDD scenario per failure mode (success, resend, concurrent, bad signature, wrong amount, late).
- Stub the create-URL and query APIs with WireMock, including timeouts and 5xx.
- Contract tests per adapter; the real sandbox runs nightly or manually.

### Choosing between two providers

Criteria: security (PCI DSS, callback signing), reliability (SLA, incident history), query API and reconciliation files, settlement time, total fees, sandbox quality and support. Write an ADR with the date the numbers were collected.

## Tips & follow-ups

- Follow-up: "Can you call the provider inside a DB transaction?" → no, it pins a connection and locks while waiting on the network.
- Senior angle: each provider gets its own timeouts, bulkhead, circuit breaker and metrics.
- Be ready to run two providers side by side (percentage routing) during a migration.
- **Common misconception:** using the provider's SDK and DTOs directly in services is fine for speed. When you switch, you rewrite the whole codebase.
