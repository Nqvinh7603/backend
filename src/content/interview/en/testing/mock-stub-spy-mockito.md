---
title: "How do mocks, stubs and spies differ when using Mockito?"
level: junior
access: free
order: 130
subtopic: unit-tests
tags: [mockito, mock, test-double]
posts: [unit-test-junit-5-va-mockito]
related: [unit-test-aaa-junit5, test-pyramid-what-to-unit-test, spring-boot-slice-tests]
quiz:
  question: "`list` is an empty `spy(new ArrayList<String>())`. The line `when(list.get(0)).thenReturn(item)` throws `IndexOutOfBoundsException`. Why, and what is the fix?"
  options:
    - "Spies cannot be stubbed; switch to `mock()`"
    - "`@ExtendWith(MockitoExtension.class)` is missing, so stubbing is off"
    - "The list is empty, so index 0 can never be stubbed"
    - "`when` calls the real `get(0)`; use `doReturn(item).when(list).get(0)`"
  answer: 3
  why: "A spy calls real code by default, so `when(list.get(0))` runs the real `get` before stubbing can happen. `doReturn(...).when(...)` registers the stub without calling the real method."
---

## Short answer

A **stub** returns canned data and you check the **result**; a **mock** is a double where you **verify interactions**; a **spy** wraps a real object and overrides only a few methods. In Mockito, `mock()` does both stubbing (`when...thenReturn`) and mocking (`verify`).

```mermaid
flowchart TD
  T["Test double"] --> S["Stub: when...thenReturn<br/>check the result"]
  T --> K["Mock: verify<br/>check interactions"]
  T --> P["Spy: wraps real object<br/>overrides some methods"]
```

**3 points to say:**

1. **Stub**: canned data, check the result; **mock**: check which method was called, with what arguments, how often, using **`verify`**.
2. A **spy** calls real code by default; stub a spy with **`doReturn`**.
3. Mockito's **strict stubs** raise `UnnecessaryStubbingException` for unused or wrong stubs.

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

## Follow-up questions

- **When should you `verify`?** Only for important side effects: sending email, publishing events, charging payments; otherwise check state/results.
- **What shouldn't be mocked?** Value objects, `List`, classes you don't own when the real thing works.
- **How does `@InjectMocks` inject?** Constructor first, then setters, then fields.
- **Trap:** "More `verify` calls make a stronger test." Verifying every call ties the test to the implementation: refactors break it even when behavior is unchanged.
