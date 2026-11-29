---
title: "How do mocks, stubs and spies differ when using Mockito?"
level: junior
access: free
order: 120
subtopic: unit-tests
tags: [mockito, mock, test-double]
posts: [unit-test-junit-5-va-mockito]
related: [unit-test-aaa-junit5, test-pyramid-what-to-unit-test, spring-boot-slice-tests]
---

## Short answer

A **stub** is a test double returning canned data so code can run; you check the **result**. A **mock** is a double whose **interactions you verify**: which method was called, with what arguments, how many times. A **spy** wraps a real object: it calls real code by default and overrides only some methods. In Mockito, `mock()` serves as both stub (`when...thenReturn`) and mock (`verify`); spies come from `spy()`.

## 1. A stub and a mock in one test?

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

**`ArgumentCaptor`**: use it when the argument is created **inside** the method under test and you need to check several fields. For one simple condition, `argThat(o -> o.total() == 100)` is shorter.

## 2. What's the trap with spies?

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");   // calls the REAL get(0) first → IndexOutOfBoundsException
doReturn("x").when(list).get(0);     // doesn't call the real method
```

With a spy, `when(spy.method())` runs the real method while stubbing; use `doReturn().when()`. Needing a spy is often a sign the **class is too big**: split out its dependencies.

## 3. What does `UnnecessaryStubbingException` tell you?

Strict stubs (the default with `MockitoExtension`) complain about unused stubs: leftover setup, or worse, **a stub with wrong arguments** so the code takes another branch and the test still passes.

- Delete unused stubs.
- Move shared stubs from `@BeforeEach` into the tests that use them.
- Use `lenient()` only on purpose.

## Summary

- Stub: canned data, check the result.
- Mock: verify interactions with `verify`.
- Spy: a real object with a few overrides; stub with `doReturn`.
- Strict stubs catch unused or wrong stubs.

## Follow-up questions

- **When should you `verify`?** Only for important side effects: sending email, publishing events, charging payments; otherwise check state/results.
- **What shouldn't be mocked?** Value objects, `List`, classes you don't own when the real thing works.
- **How does `@InjectMocks` inject?** Constructor first, then setters, then fields.
- **Trap:** "More `verify` calls make a stronger test." Verifying every call ties the test to the implementation: refactors break it even when behavior is unchanged.
