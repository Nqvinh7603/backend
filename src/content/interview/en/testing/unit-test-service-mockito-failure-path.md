---
title: "Unit-testing a service with JUnit 5 and Mockito: which cases do you test, and how do you check \"nothing is written on failure\"?"
level: junior
access: pro
order: 140
subtopic: unit-tests
tags: [junit5, mockito, unit-test, verify]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, unit-test-aaa-junit5, test-pyramid-what-to-unit-test]
quiz:
  question: "You test the declined-payment case of `OrderService.placeOrder`. Which line proves no order was saved?"
  options:
    - "`verify(orderService, never()).placeOrder(any())`"
    - "`assertNotNull(orderRepository)`"
    - "`verify(orderRepository, never()).save(any())`"
    - "`when(orderRepository.save(any())).thenReturn(null)`"
  answer: 2
  why: "`never()` on the repository mock asserts that `save` was not called. Mocking `orderService` itself means no real code runs; stubbing `save` to return `null` checks nothing."
  wrong:
    - "`orderService` is the real object under test, not a mock, so it cannot be verified; the test must call `placeOrder` anyway."
    - "This only shows the repository mock exists; it says nothing about whether `save` was called."
    - "This is a stub that sets a return value, not a check; the test stays green even if `save` is called."
---

## Short answer

Mock the **dependencies** (repository, payment gateway) and use the **real object** for the class under test. One test per behavior: **the success case**, **each failure case**, and in failure cases **assert no side effects** with `verify(..., never())`.

```mermaid
flowchart TD
  T["Real OrderService"] --> P["mock PaymentGateway"]
  T --> R["mock OrderRepository"]
  P -->|"OK"| S["assert: save once"]
  P -->|"declined"| N["assert: throws, save never()"]
```

**3 points to say:**

1. Never mock the class under test.
2. Failure cases matter as much as success.
3. `never()` proves nothing was written.

## 1. What do the two tests look like?

Like testing a car's brakes: you don't only check that it drives, you check that it stops when you brake.

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock PaymentGateway payment;
    @Mock OrderRepository orders;
    @InjectMocks OrderService service;

    @Test void savesOrderWhenPaymentSucceeds() {
        when(payment.charge(any())).thenReturn(Receipt.ok("tx-1"));
        service.placeOrder(cart());
        verify(orders).save(argThat(o -> o.status() == PAID));
    }

    @Test void savesNothingWhenPaymentDeclined() {
        when(payment.charge(any())).thenThrow(new PaymentDeclinedException());
        assertThrows(PaymentDeclinedException.class, () -> service.placeOrder(cart()));
        verify(orders, never()).save(any());
    }
}
```

## 2. How do you pick the cases?

- **Success**: the returned result and the data that gets saved.
- **Failures**: bad input, a dependency throwing, out of stock. One test each, named after the behavior.
- **Boundaries**: an empty cart, quantity 0, exactly at the limit.

## Follow-up questions

- **`@InjectMocks` or `new`?** `new OrderService(payment, orders)` is clearer and fails to compile when the constructor changes.
- **How do you check "no email was sent"?** `verifyNoInteractions(mailer)`.
- **Trap:** "`spy(service)` and stub a few of its methods to make it easier." Then you're testing a modified copy, not the real code.
