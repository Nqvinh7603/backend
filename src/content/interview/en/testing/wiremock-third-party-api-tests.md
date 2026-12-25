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

**WireMock** runs a **fake HTTP server** inside the test. Your real client calls it over the network, so the test checks **JSON, timeouts and error handling**.

```mermaid
flowchart TD
  T["Test"] -->|"stubFor: 200, 503, 3 s delay"| W["WireMock"]
  C["Real PaymentClient<br/>RestClient + timeout"] -->|"HTTP"| W
  T -->|"verify the request sent"| W
```

**3 points to say:**

1. It tests the client's network side: timeouts, status codes, JSON.
2. Failures on demand: 503, slow responses, dropped connections.
3. No calls to the real API in CI.

## 1. How do you write it?

Like a rehearsal with an actor playing the customer: you write the script.

```java
@WireMockTest(httpPort = 8089)
class PaymentClientTest {
    @Test void timesOutAfterTwoSeconds() {
        stubFor(post("/charges").willReturn(okJson("{\"id\":\"c1\"}").withFixedDelay(3000)));
        assertThrows(PaymentTimeoutException.class, () -> client.charge(order));
    }
}
```

## 2. Which cases should you cover?

- **Success**: check the request body with `verify(postRequestedFor(...).withRequestBody(...))`.
- **4xx and 5xx**: the client turns them into business errors instead of leaking raw HTTP errors.
- **Slow or dropped connections**: `withFixedDelay`, `withFault(Fault.CONNECTION_RESET_BY_PEER)`.

## Follow-up questions

- **How do you point Spring Boot at WireMock?** Set the base URL with `@DynamicPropertySource` or a test-only property.
- **What if the stub drifts from the real API?** Add contract tests, see [contract testing](https://steelreed.com/en/interview/testing/consumer-driven-contract-testing/).
- **Trap:** "Mocking `PaymentClient` is enough." It doesn't test timeouts, JSON or error mapping, exactly where things break.
