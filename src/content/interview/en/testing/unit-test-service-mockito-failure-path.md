---
title: "Unit-testing a service with JUnit 6 and Mockito: which cases do you test, and how do you check \"nothing is written on failure\"?"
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

Use the real object for the class under test and mock its dependencies. Write one test for the success case and one for each failure case. On failure, check both the exception and that nothing was written, using `verify(..., never())`.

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

## 1. Testing an accepted and a declined payment

When the gateway declines the card, `placeOrder` must throw `PaymentDeclinedException` and must not save an order. Those are two separate facts, so the second test has two checks.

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

`service` is a real object; only `payment` and `orders` are mocks. `verify` works only on mocks and spies.

## 2. Picking cases from the branches of `placeOrder`

Read the method from top to bottom. Every place it can stop early is a case: an invalid cart, no stock, a payment that throws. Give each one its own test, named after the behavior like `savesNothingWhenPaymentDeclined`, so a red test tells you what broke.

Then add the boundary values: an empty cart, quantity 0, a total exactly at the limit.

## Follow-up questions

- **`@InjectMocks` or `new`?** `new OrderService(payment, orders)` is clearer, and the test stops compiling when the constructor changes.
- **How do you check that no email was sent?** `verifyNoInteractions(mailer)`.
- **Should you `spy(service)` and stub some of its methods?** No, the stubbed part is real code that is no longer tested.
- **Trap:** A failure case with only `assertThrows` isn't enough. Code that calls `save` before `charge` still throws the right exception, and the test never notices.
