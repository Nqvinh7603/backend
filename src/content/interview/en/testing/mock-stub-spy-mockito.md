---
title: "How do mocks, stubs and spies differ when using Mockito?"
level: junior
access: free
order: 20
tags: [mockito, mock, test-double]
posts: [unit-test-junit-5-va-mockito]
related: [unit-test-aaa-junit5, test-pyramid-what-to-unit-test, spring-boot-slice-tests]
---

## Short answer

A stub is a test double that returns canned data so the code can run — you check the **result**. A mock is a double whose **interactions** you verify: which method was called, with what arguments, how many times. A spy wraps a real object: it calls real code by default and overrides only a few methods. In Mockito, `mock()` serves as both a stub (`when...thenReturn`) and a mock (`verify`); spies come from `spy()`.

## Deep dive

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock PaymentGateway gateway;
    @Mock OrderRepository repo;
    @InjectMocks OrderService service;
    @Captor ArgumentCaptor<Order> orderCaptor;

    @Test
    void savesPaidOrder() {
        when(gateway.charge(any())).thenReturn(new ChargeResult("OK"));   // stub
        service.checkout(new Cart(/*...*/));
        verify(repo).save(orderCaptor.capture());                          // mock
        assertThat(orderCaptor.getValue().status()).isEqualTo(PAID);
    }
}
```

### ArgumentCaptor

Use it when the object passed to a dependency is created **inside** the method under test and you want to check several of its fields. For a single simple condition, `argThat(o -> o.total() == 100)` is shorter.

### Spies and doReturn

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");   // calls the REAL get(0) first -> IndexOutOfBoundsException
doReturn("x").when(list).get(0);     // doesn't call the real method
```

With a spy, `when(spy.method())` executes the real method while stubbing; `doReturn().when()` avoids that. Needing a spy is often a sign the class is too big — extract the dependency.

### UnnecessaryStubbingException

Strict stubs (the default with `MockitoExtension`) fail when a stub is never used: the test has extra setup, or worse, the stub has the wrong arguments so the real code takes another branch and the test still passes. Fix it by deleting unused stubs and moving shared stubs from `@BeforeEach` into the tests that need them; use `lenient()` only deliberately.

## Tips & follow-ups

- Prefer checking **state/results**; `verify` only important side effects (sending email, publishing an event, charging a payment).
- Don't mock value objects, `List`, or types you don't own when the real thing will do.
- **Common misconception:** more `verify` calls make a test stronger. Verifying every call couples the test to the implementation, so refactoring breaks it even when behaviour is unchanged.
