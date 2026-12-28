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

Wrap the provider behind your own interface (an anti-corruption layer) so their codes and DTOs stay out of business code. An unfamiliar code becomes `UNKNOWN`, never success.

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

## 1. Keep provider codes out of business logic with an adapter

`if ("00".equals(responseCode))` inside `OrderService` relies on VNPay's own code. Leave that line there and, the day you add a second gateway, you have to hunt down every place like it. Let business code know only this interface:

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
}
class VnpayGateway implements PaymentGateway { /* sign, convert units, map codes */ }
```

Switching gateways means writing one more class; `OrderService` stays as it is.

## 2. Map unfamiliar status codes to `UNKNOWN`

Say the gateway returns `R07`, which isn't in the docs. Call it success and you may ship goods without being paid. Call it failure and let the customer pay again, and they may be charged twice. The adapter returns `UNKNOWN` and raises an alert, and the order waits for a status query or reconciliation.

## 3. Test the integration with fakes and WireMock

Business tests use a fake `PaymentGateway` with no network. Adapter tests use WireMock in place of the provider's API, including a timeout case and a 5xx case. For callbacks, sign them with a test key and call your own endpoint. The real sandbox runs nightly, and a red run there doesn't block merging.

## 4. Security, timeouts and transactions before production

- Don't store card data. Use the provider's page or input fields to keep your PCI DSS scope as small as possible.
- Give each provider its own timeout, circuit breaker and metrics.
- Don't call them inside a DB transaction: waiting on the network also holds the connection and its locks.

## Follow-up questions

- **How do you choose between two providers?** Security, SLA, whether they offer a query API and reconciliation files, fees, sandbox; write the reasons in an ADR.
- **Should you keep their original code?** Yes, in a log or a separate column for lookups, while business code reads only the mapped status.
- **Trap:** Using the DTOs from their SDK directly saves a few classes at first; when you switch, you edit the whole codebase.
