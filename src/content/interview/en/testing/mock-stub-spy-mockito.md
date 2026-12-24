---
title: "How do mocks, stubs and spies differ when using Mockito?"
level: junior
access: pro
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
  wrong:
    - "A spy can be stubbed; use the `doReturn(...).when(spy)` form so the real method does not run."
    - "That extension only initializes `@Mock` and `@Spy` fields. A direct `spy(...)` call can be stubbed without it."
    - "With `doReturn` the real `get(0)` never runs, so index 0 of an empty list can be stubbed."
---

## Short answer

A **stub** returns canned data and you check the **result**. A **mock** lets you check **whether it was called**. A **spy** wraps a real object and overrides only a few methods.

```mermaid
flowchart TD
  T["Test double"] --> S["Stub: when...thenReturn<br/>check the result"]
  T --> K["Mock: verify<br/>check interactions"]
  T --> P["Spy: wraps real object<br/>overrides some methods"]
```



**3 points to say:**

1. Stubs use `when...thenReturn`; mocks are checked with `verify`.
2. A spy calls real code; stub a spy with `doReturn`.
3. Unused stubs raise `UnnecessaryStubbingException`.

## 1. A stub and a mock in one test?

Like a rehearsal: the stand-in (stub) reads prepared lines, the director (mock) writes down who said what.

```java
when(gateway.charge(any())).thenReturn(new ChargeResult("OK")); // stub
service.checkout(cart);
verify(repo).save(any(Order.class));                            // mock
```

## 2. What is the spy trap?

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");  // calls the REAL get(0) → IndexOutOfBoundsException
doReturn("x").when(list).get(0);    // correct: the real method is not called
```

Needing a spy often means the class is too big; split out the dependency.

## 3. What does `UnnecessaryStubbingException` tell you?

Mockito (strict mode, the default with `MockitoExtension`) reports a stub **nobody used**.

- It may just be extra setup: delete it.
- Worse: a stub with **wrong arguments**, so the code took another branch and the test still passed.
- Use `lenient()` only when you really need it.

## Follow-up questions

- **When should you `verify`?** For important side effects: sending email, charging a payment, publishing an event.
- **What should you not mock?** Value objects, `List`, external libraries you can use for real.
- **Trap:** "More `verify` calls make a stronger test." The test sticks to the implementation and breaks on refactoring even when behavior is unchanged.
