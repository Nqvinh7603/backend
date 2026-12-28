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

A stub returns canned data so the code can continue, and you check the result. A mock lets you check whether a method was called. A spy wraps a real object and overrides only a few methods.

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

## 1. A `checkout` test that uses a stub and a mock

A test for `checkout` shouldn't call the real payment gateway, so `gateway.charge` is set up to return `OK`. That lets the code reach the step that saves the order, and the last line checks that `repo.save` was called.

```java
when(gateway.charge(any())).thenReturn(new ChargeResult("OK")); // stub
service.checkout(cart);
verify(repo).save(any(Order.class));                            // mock
```

Both `gateway` and `repo` are created with `mock()` or `@Mock`. Which name fits depends on whether the test uses the object to supply data or to check a call.

## 2. Stubbing a spy needs `doReturn`

A spy runs real code until you stub it. Java evaluates `list.get(0)` before it calls `when(...)`, so on an empty list the exception is thrown before the stub is registered.

```java
List<String> list = spy(new ArrayList<>());
when(list.get(0)).thenReturn("x");  // calls the real get(0): IndexOutOfBoundsException
doReturn("x").when(list).get(0);    // the real method is not called
```

If you have to spy on the class under test, it is usually doing too much. Move the part you want to fake into a separate dependency.

## 3. `UnnecessaryStubbingException` reports an unused stub

`MockitoExtension` is strict by default and fails the test when nothing calls a stub. If it is leftover setup, delete it. Also check whether the code took a different branch from the one you meant to test. Keep `lenient()` for stubs in shared setup that some tests really don't need.

## Follow-up questions

- **When should you `verify`?** When the side effect is the thing being tested: sending email, charging a payment, publishing an event.
- **What should you not mock?** Value objects, `List`, and libraries that can run for real inside the test.
- **Trap:** Adding `verify` for every call ties the test to the implementation. After a refactor the behavior is the same, yet the test fails.
