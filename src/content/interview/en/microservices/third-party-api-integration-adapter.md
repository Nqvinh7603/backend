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
  wrong:
    - "An unfamiliar code means the outcome is unknown. Calling it success can ship goods with no money received."
    - "The provider's codes leak into business logic, which the adapter exists to prevent. Switching providers then touches it all."
    - "`R07` could be a kind of success or still pending. Letting the customer pay again may charge twice."
---

## Short answer

Wrap the provider behind **your own interface** (an anti-corruption layer) so their status codes, DTOs and money units **don't leak into business code**. Map unknown codes to **`UNKNOWN`**, never to success.

```mermaid
flowchart TD
  B["Business code"] --> I["PaymentGateway interface"]
  I --> V["VnpayGateway adapter"]
  I --> O["Another provider's adapter"]
  V -->|"unknown code"| U["UNKNOWN with an alert"]
```

**3 points to say:**

1. One adapter per provider.
2. Unknown codes are `UNKNOWN`, with an alert.
3. Test with fakes and WireMock.

## 1. What does the interface look like?

Like a travel plug adapter: your device keeps its plug, and you only swap the adapter for each country.

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
}
class VnpayGateway implements PaymentGateway { /* sign, convert units, map codes */ }
```

An unknown code like `R07`: treating it as success may ship goods unpaid; treating it as failure and charging again may charge twice. So it is `UNKNOWN`, waiting for a status query or reconciliation.

## 2. How do you test without the sandbox?

- Business code is tested against a **fake** of the interface.
- The adapter is tested with **WireMock** simulating the API, including timeouts and 5xx.
- Callbacks: sign them with a test key and call the endpoint directly.
- The real sandbox runs nightly and **doesn't block CI**.

## 3. What else should you watch?

- **Never store card data**: redirect or use the provider's input fields to stay out of PCI DSS scope.
- Each provider gets its own timeout, circuit breaker and metrics.
- Don't call the provider inside a DB transaction: it holds connections and locks while waiting on the network.

## Follow-up questions

- **How do you choose between two providers?** Security, SLA, query API, reconciliation files, fees, sandbox quality; record it as an ADR.
- **Pass their raw code up to business logic?** No: provider codes would spread across the codebase.
- **Trap:** "Use the provider's SDK and DTOs directly, it's faster." Switching later means editing the whole codebase.
