---
title: "Unit tests when AI writes them for you: test decisions, not wiring (JUnit and Mockito)"
description: "AI can generate dozens of green tests in seconds; the question is whether they go red when the logic is wrong. What to unit-test, AAA, JUnit 5/6, Mockito (stubs, mocks, spies, fakes, strict stubs, ArgumentCaptor), injecting a Clock, how to review AI-written tests, and measuring with mutation testing instead of coverage."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [unit-test, junit, mockito, test-pyramid, mutation-testing]
---

> **Testing in Spring Boot** series: **1. Unit testing with JUnit and Mockito** · [2. Slice tests and Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers)

:::summary
```mermaid
flowchart TD
  A{"What is the code?"} -->|"A decision"| B["Unit test"]
  A -->|"Wiring"| C["Slice or integration test"]
  B --> G{"Remove the logic: does a test fail?"}
  G -->|"No"| X["Useless test: rewrite it"]
  G -->|"Yes"| OK["Keep it"]
```

- A test has value when it **fails on wrong behavior**; a test that passes for every implementation is useless.
- Unit-test **decisions** (branches, calculations, normalization, ordering); leave **wiring** to slice/integration tests.
- **Stub** to feed data, **verify** to check side effects; don't mock value objects or third-party libraries.
- **Coverage** measures lines executed, not checked; **mutation testing** (PIT) measures a suite's strength.
- AI writes tests fast but tends toward **mirror tests** without boundary values; ask "which test fails if I delete this line?".

**Read on if:** your team lets AI generate tests, coverage is high, and bugs still slip through.
:::

::::sheet
### Why developers write tests
Automated tests are a safety net for change: they catch **regressions** (old bugs returning) and let you **refactor without fear**. Their value grows with how often code changes.

- Fixing bug A breaks B: a test fails on your machine
- Test names are living docs for business rules
- Bug fix: write a failing reproduction first, then fix
- Skip getters/setters and pass-through code

### What to unit test
The test pyramid is a cost principle, not a required ratio. Unit tests cover **decisions**; the **wiring** belongs to slice/integration tests.

| Kind of code | Test with |
| --- | --- |
| Branches, calculations, normalization | Unit test |
| Required order (check duplicate → hash) | Unit test with `InOrder` |
| HTTP mapping, JPQL queries | Slice test |
| Repository pass-through | No unit test |

### AAA structure
Each test has Arrange (set up), Act (call **one** behaviour), Assert (check the result); BDD calls it Given–When–Then. The name states the expected outcome.

```java
@Test
void rejectsDuplicateEmailWithoutHashingOrSaving() {
  when(users.existsByEmailIgnoreCase("an@example.dev"))
      .thenReturn(true);
  assertThatThrownBy(() -> service.create(req))
      .isInstanceOf(DuplicateResourceException.class);
  verify(users, never()).save(any());
  verifyNoInteractions(encoder);
}
```

### Stub, mock, spy, fake
A **stub** feeds data, a **mock** checks side effects; stub queries, verify commands. `MockitoExtension` turns on **strict stubs**: an unused stub fails the test.

| Kind | Mockito |
| --- | --- |
| Stub | `when(..).thenReturn(..)` |
| Mock | `verify(..)`, `never()` |
| Spy | `doReturn(..).when(spy).m()` |
| Fake | Hand-written `InMemoryUserRepository` |

### Measuring test strength
Coverage measures lines **executed**, not lines **checked**. Ask "if I delete this line, which test fails?", and measure with **mutation testing** (PIT).

```mermaid
flowchart TD
  A["PIT edits code: > to >="] --> B["Rerun the test suite"]
  B --> C{"Any test fails?"}
  C -->|"Yes"| D["Mutant killed"]
  C -->|"No"| E["Mutant survives: a test is missing"]
```

### Remember
- Don't mock value objects, DTOs, records or entities.
- Wrap third-party SDKs in an adapter; mock your own interface.
- Inject a `Clock` to test time; don't call `Instant.now()`.
- Unit tests can't see race conditions; a UNIQUE constraint stops them.
### Interview points
- Mock vs stub? → A stub feeds data, a mock checks side effects.
- 85% coverage, bugs still slip? → Use mutation testing, read surviving mutants.
- Mock `RestTemplate`? → No; wrap an adapter, test it with WireMock.
### Common mistakes
- Mirror tests: stub, call, verify that call, catching no bugs.
- Using `when(spy.get(0))`: the real method runs while stubbing.
- Silencing strict stubs with `lenient()` instead of deleting the extra stub.
::::

::::lab
**Task:** Unit test MiniWallet's `NotifyingTransferService` (Phase 0, `wallet-core`) with a mocked repository and `Notifier` and a fixed `Clock`, then watch an `anyString()` stub let a bug through.

**Write yourself:** `NotifyingTransferService`, `NotifyingTransferServiceTest` · **Agent may help with:** the `mockito-junit-jupiter` dependency, interfaces `AccountRepository`, `Notifier`, record `TransferNotice`.

1. Write `NotifyingTransferService(AccountRepository, Notifier, Clock)`: find both accounts, debit, credit, `save` both, and only then call `notifier.transferCompleted(...)` with `clock.instant()`.
2. Write the success test with `@ExtendWith(MockitoExtension.class)`, stubbing `find("A")`, `find("B")`, `Clock.fixed(...)`; catch the `TransferNotice` with an `ArgumentCaptor` and compare the whole record.
3. Write the insufficient-funds test: `assertThrows`, then `verify(notifier, never())` and `verify(repo, never()).save(any())`.
4. Write the unknown-receiver test: `find("X")` returns `Optional.empty()`, then `verifyNoInteractions(notifier)`.
5. Add one weak test: `when(repo.find(anyString())).thenReturn(Optional.of(a), Optional.of(b))`, only `verify` that the notifier was called.

### What you should see
```text
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0 -- in miniwallet.core.NotifyingTransferServiceTest
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 -- in miniwallet.core.NotifyingTransferServiceAnyStubTest
```

### Break it
Mistype the receiver lookup as `accounts.find(fromId)`. The `anyString()` test stays green because the stub returns `a` then `b` whatever the id; the exact-id test fails with `expected: <700.00 VND> but was: <1000.00 VND>` (A paid A), and strict stubs fail the insufficient-funds test with `UnnecessaryStubbingException` because nobody calls `find("B")` any more.

### Questions the agent asks you
- Why inject a `Clock` instead of calling `Instant.now()` in the service?
- When do you use an `ArgumentCaptor`, and when `eq(...)` or `argThat(...)`?
- Should you mock `Account` or create a real one? What do you lose with a mock?
::::

## 1. The problem

The AI generates 40 tests for `DiscountService`: 92% coverage, CI green. A PR changes `>=` to `>` at the 500,000 VND threshold, and no test fails. Customers spending exactly 500,000 VND **lose their discount for two weeks**. The tests only tried 100,000 and 1,000,000.

## 2. Key idea

A test can only catch a bug if at least one wrong implementation makes it fail. Tests that mirror the implementation, or never touch boundary values, pass for correct and broken code alike.

| Weak test | Why it stays green | How to spot it |
| --- | --- | --- |
| Mirror test | stub `findById`, call, assert what was stubbed | no branch or calculation is checked |
| Missing boundaries | only values far from the threshold | no 499,999 or 500,000 |
| Over-broad stubs | `any()` matches even the wrong id | `anyString()`, `any()` everywhere |
| Verify instead of assert | checks "was called", not the result | `verify(...)` without `assertThat` |
| Mocked value objects | the test checks the mock, not the logic | `mock(Money.class)` |

### 2.1 Which technique?

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Unit test (no Spring) | business branches, pricing, normalization, required ordering | a method that just calls a repository and returns |
| Slice / integration test | JSON mapping, queries, transactions, UNIQUE constraints | pure logic already unit-tested |
| Mock (Mockito) | dependencies you own: repositories, a `Notifier` | value objects, DTOs, records, the class under test |
| `verify` / `never()` | the side effect is the outcome: saving, sending mail | queries: assert results instead |
| Mutation testing (PIT) | packages with important logic, run nightly | every commit across the whole repo |

The test pyramid is a cost principle, not a mandatory ratio: for a CRUD service, integration tests make up most of it. Time always comes through an injected `Clock`, never `Instant.now()` in code under test.

## 3. In Java

AAA (Arrange, Act, Assert), one behavior per test, stubs with concrete values, and assertions on what must **not** happen too.

```java
@ExtendWith(MockitoExtension.class)                   // strict stubs: an unused stub fails the test
class UserServiceTest {
    @Mock UserRepository users;
    @Mock PasswordEncoder encoder;
    @InjectMocks UserService service;

    @Test
    void rejectsDuplicateEmailWithoutHashingOrSaving() {
        when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);

        assertThatThrownBy(() -> service.create(new CreateUserRequest("  AN@Example.dev ", "pw")))
            .isInstanceOf(DuplicateResourceException.class);

        verify(encoder, never()).encode(any());          // fails if hashing happens before the duplicate check
        verify(users, never()).save(any());
    }
}
// fails if trim/toLowerCase is dropped (the stub won't match), or if the check and hash are reordered
```

Spring Boot 4 brings JUnit 6 and Mockito 5; the Jupiter API is unchanged. `@MockBean` is gone; use `@MockitoBean`. Other languages: Go uses table-driven tests and interface fakes; Jest has `jest.fn()`.

::::deep[Stubs, mocks, spies, fakes]
| Kind | Purpose | Mockito |
| --- | --- | --- |
| Stub | supply indirect input | `when(repo.exists(..)).thenReturn(true)` |
| Mock | check indirect output | `verify(repo).save(..)`, `never()` |
| Spy | real object with a few methods overridden | `spy(real)`, `doReturn(..).when(spy).m()` |
| Fake | a simple hand-written implementation with state | `InMemoryUserRepository` |

Use an `ArgumentCaptor` to check the saved object (hashed password, normalized email). Don't use `lenient()` to switch off strict stubs: an unused stub means the test no longer matches the code.
::::

## 4. Working with AI

**Give the AI:** listing a method's branches and boundary values, AAA test skeletons, reading PIT reports and proposing tests for surviving mutants.

**Check in AI-written code:**

- [ ] Each test names a line that, deleted or flipped, makes it fail.
- [ ] Boundary values are present (threshold, threshold minus one, 0, empty, null).
- [ ] Stubs use concrete values; `any()` only where it truly doesn't matter.
- [ ] No `mock(...)` of records, DTOs, entities or the class under test.
- [ ] No `Instant.now()` or `Thread.sleep` in tests.

## 5. Exercises

### Exercise 1: "100% covered"

The AI tests `boolean isEligible(long amount) { return amount >= 500_000; }` and reports "100% line and branch coverage":

```java
@Test void smallOrderIsNotEligible() { assertThat(service.isEligible(100_000)).isFalse(); }
@Test void largeOrderIsEligible()    { assertThat(service.isEligible(1_000_000)).isTrue(); }
```

Which mutant survives? Add exactly the test you need.

::::deep[Solution to Exercise 1]
The "`>=` becomes `>`" mutant (PIT's conditional boundary) survives: `100_000` and `1_000_000` give the same result for both versions. Coverage is 100% because both branches run, but the threshold itself is never touched.

```java
@ParameterizedTest
@CsvSource({"499999, false", "500000, true"})
void eligibilityStartsExactlyAtThreshold(long amount, boolean expected) {
    assertThat(service.isEligible(amount)).isEqualTo(expected);
}
```

`500000, true` kills the `>` mutant; `499999, false` kills a shifted-threshold mutant.
::::

### Exercise 2: A flaky test

`tokenExpiresAfterSevenDays` fails about 1 in 50 CI runs and passes on rerun: `expected: false but was: true`. The service calls `Instant.now()`; the test creates the token with `Instant.now().plus(Duration.ofDays(7))`. Diagnose and fix.

::::deep[Solution to Exercise 2]
The test and the service read the clock at two different moments; when CI is slow or GC pauses in between, the boundary comparison flips. Don't add retries to make it "green".

Fix: inject a `Clock` into the service (`Clock.systemUTC()` in production); tests use `Clock.fixed(...)` and `Clock.offset(fixed, Duration.ofDays(8))` to cross the boundary deterministically; add a test exactly at `expiresAt`.
::::

## Summary

- A test has value when it fails on wrong behavior.
- Unit tests for decisions, slice/integration tests for wiring.
- Stub concrete values; don't mock value objects.
- Coverage doesn't measure a suite's strength; mutation testing does.
- Time comes through an injected `Clock`.

Read more: [Slice tests and Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers).

## Useful phrases for interviews

- "I unit-test decisions and integration-test the wiring."
- "Every bug fix starts with a failing test, so the regression can't come back."
- "I stub queries and verify commands."
- "If a test doesn't go red when I delete the logic, it isn't testing anything."
- "Strict stubs fail the test when a stubbing is never used, which keeps tests honest."
- "I inject a Clock so tests can control time instead of sleeping."
- "Don't mock what you don't own; wrap it in an adapter and integration-test the adapter."
- "Coverage tells you what ran; mutation testing tells you what your tests would notice."
- "The test pyramid is about cost, not a fixed ratio."
- "A mock can't show you a check-then-act race; only the unique constraint and a real database can."
