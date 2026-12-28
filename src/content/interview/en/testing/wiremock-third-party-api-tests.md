---
title: "How do you test code that calls a third-party API with WireMock, including when the API is slow or failing?"
level: mid
access: pro
order: 230
subtopic: integration-tests
tier: extended
tags: [wiremock, integration-test, http-client, timeout]
posts: [tich-hop-api-ben-thu-ba, test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, mock-stub-spy-mockito, third-party-api-integration-adapter]
quiz:
  question: "You want proof that the payment gateway client has a 2-second timeout and reports a clear error when it's exceeded. Which test proves it?"
  options:
    - "Mock the `PaymentClient` interface with Mockito and make it throw `TimeoutException`"
    - "Call the gateway's real sandbox in CI"
    - "Start the app and pull the network cable by hand"
    - "A WireMock stub returning 200 after `withFixedDelay(3000)`, asserting the client reports a timeout"
  answer: 3
  why: "Only a real HTTP server exercises the client's timeout settings, serialization and error mapping. A mocked interface skips exactly that; a real sandbox is slow, unreliable and can't produce failures on demand."
  wrong:
    - "The mock replaces the client itself, so the real 2-second timeout setting and error mapping never run."
    - "A real sandbox will not be 3 seconds slow on demand, and it ties CI to the network and an outside service."
    - "A manual step is not repeatable and does not run in CI; a cut cable also differs from a slow server."
---

## Short answer

WireMock starts a fake HTTP server inside the test. Your real client calls it over HTTP, so the test covers the JSON sent and received, timeouts, and what happens when the API fails.

```mermaid
flowchart TD
  T["Test"] -->|"stubFor: 200, 503, 3 s delay"| W["WireMock"]
  C["Real PaymentClient<br/>RestClient + timeout"] -->|"HTTP"| W
  T -->|"verify the request sent"| W
```

**3 points to say:**

1. It tests the client's HTTP side: timeouts, status codes, JSON.
2. Failures on demand: 503, slow responses, dropped connections.
3. CI never calls the real API.

## 1. Testing a 2-second timeout with `withFixedDelay(3000)`

The payment gateway accepts the request and answers three seconds later, but the client may only wait two. A real sandbox won't be slow exactly when you need it to be. WireMock will:

```java
@WireMockTest(httpPort = 8089)
class PaymentClientTest {
    @Test void timesOutAfterTwoSeconds() {
        stubFor(post("/charges").willReturn(okJson("{\"id\":\"c1\"}").withFixedDelay(3000)));
        assertThrows(PaymentTimeoutException.class, () -> client.charge(order));
    }
}
```

`client` is the real `PaymentClient` with its base URL set to `localhost:8089`. If someone removes the timeout setting by accident, the client waits the full 3 seconds, gets a 200, and the test fails because nothing was thrown.

## 2. Covering success, 4xx, 5xx and dropped connections

The success case should check the outgoing side too: `verify(postRequestedFor(...).withRequestBody(...))` tells you whether the amount and order id are in the right place in the JSON.

For 4xx and 5xx, the client should turn the response into a business error such as "card declined" or "gateway unavailable", so callers don't have to read HTTP codes. Simulate a connection that drops midway with `withFault(Fault.CONNECTION_RESET_BY_PEER)`. A timeout deserves its own exception, because at that point you don't know whether the money was taken.

## Follow-up questions

- **How do you point Spring Boot at WireMock?** Set the base URL with `@DynamicPropertySource` or a test-only property.
- **What if the stub drifts from the real API?** Tests stay green although the API has changed. For internal services add [contract tests](https://steelreed.com/en/interview/testing/consumer-driven-contract-testing/); for a third party, run a few tests against its sandbox on a schedule.
- **Trap:** Mocking `PaymentClient` with Mockito replaces the very part you need to test. A wrong timeout setting or a mismatched JSON field name still reaches production.
