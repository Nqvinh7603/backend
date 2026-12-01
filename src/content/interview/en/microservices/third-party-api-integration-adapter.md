---
title: "How do you integrate a third-party API so the provider is swappable and CI-testable?"
level: mid
access: pro
order: 510
subtopic: integrations
tags: [integration, anti-corruption-layer, testing]
posts: [tich-hop-api-ben-thu-ba, thanh-toan-ipn-muon-va-doi-soat]
related: [webhook-handler-security-ordering, payment-ipn-vs-return-url, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "A provider returns an unfamiliar status code `R07` that is not in the adapter's mapping table. What should the adapter do?"
  options:
    - "Map it to `UNKNOWN` with an alert, never treat it as success"
    - "Treat it as success, since it is not on the list of error codes"
    - "Pass the raw `R07` up so the business layer can interpret it"
    - "Treat it as failed and let the customer pay again right away"
  answer: 0
  why: "An unknown code means an unknown outcome: success may ship without payment, failure plus a retry may charge twice. Passing the raw code up leaks the provider's codes into business logic."
---

## Short answer

Wrap the provider behind **an interface of your own** (an **anti-corruption layer**) so their status codes, DTOs, currency units and signing **don't leak into business code**; switching or adding a provider means adding an adapter. Business tests use a **fake**, adapter tests use **WireMock**, and the real sandbox **doesn't block CI**.

```mermaid
flowchart TD
  B["Business code"] --> I["PaymentGateway interface"]
  I --> V["VnpayGateway adapter"]
  I --> O["Another provider's adapter"]
  V -->|"unknown code"| U["UNKNOWN with an alert"]
```

**3 points to say:**

1. **Anti-corruption layer**: your own interface, **one adapter per provider**; their codes, DTOs and currency units **never leak into business logic**.
2. An unknown code → **`UNKNOWN`** with an alert, **never** read as success; **don't store card data** to stay out of PCI DSS scope.
3. Testing: **fakes** for business logic, **WireMock** for adapters (including timeouts, 5xx), the sandbox **doesn't block CI**; choose providers by criteria + an **ADR**.

## 1. What does the interface look like?

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
    CallbackResult verifyCallback(Map<String, String> raw);
}
class VnpayGateway implements PaymentGateway { /* sign, convert units, map codes */ }
```

- Unknown codes → **`UNKNOWN`** with an alert, **never** mistaken for success.
- The payment-attempt table is **provider-independent**.
- **Never store card data**: redirect or embedded fields to stay out of PCI DSS scope.

## 2. How do you test without depending on the sandbox?

- **Signature unit tests** with fixed sample parameters and signatures.
- **Integration tests** with Testcontainers (a real DB): sign callbacks yourself with a test key and call the endpoint directly; one BDD scenario per failure mode (success, resend, concurrency, bad signature, wrong amount, late arrival).
- The create-URL and query APIs mocked with **WireMock**, including timeouts and 5xx.
- **Contract tests** per adapter; the real sandbox runs nightly or manually.

## 3. How do you choose between two providers?

| Criterion | What to ask |
|---|---|
| Security | PCI DSS, how callbacks are signed |
| Reliability | SLA, incident history |
| Operations | Query API, reconciliation files, settlement time |
| Cost | Total fees |
| Development | Sandbox quality, support |

Write an **ADR** with the date the figures were collected.

## Follow-up questions

- **Can you call the provider inside a DB transaction?** No: it holds the connection and locks while waiting on the network.
- **Fault tolerance per provider?** Each gets its own timeout, bulkhead, circuit breaker and metrics.
- **Trap:** "Use the provider's SDK and DTOs directly to save time." When you switch, you have to edit the whole codebase.

::::deep[Running two providers side by side during a switch]
With a shared interface, switching providers works like a canary deploy: **percentage routing** (e.g. 5% of new transactions through the new adapter), compare success rate, latency, signature errors and reconciliation results between the two, then ramp up. In-flight transactions still finish with the old provider, because callbacks and queries must go to where they were created.
::::
