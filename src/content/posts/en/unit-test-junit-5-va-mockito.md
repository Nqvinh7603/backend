---
title: "Unit tests when AI writes them for you: test decisions, not wiring (JUnit and Mockito)"
description: "40 green tests and 92% coverage, yet a >= turned into > slips through and customers lose their discount for two weeks. How to read a test suite written by AI and tell whether it catches bugs, and how to write tests worth keeping."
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
A test is worth keeping when some wrong version of the code would make it fail. Unit tests suit the places where code decides or calculates; queries and the wiring between layers belong to tests with a real database. Coverage only tells you which lines ran. To learn whether your tests notice a change, change the code and run them again, or let a tool such as PIT do it for you.
:::

::::sheet
### How unit tests help when code changes
Automated tests catch a **regression**, which is working behaviour broken by a later change.

- If fixing bug A breaks B, a test fails on your machine
- Test names tell you the business rules
- Before fixing a bug, write a test that reproduces it
- Getters, setters and pass-through code don't need tests

### Which code to unit test
Unit tests suit code that decides or calculates. Leave queries, HTTP mapping and the wiring between layers to slice or integration tests.

| Kind of code | Test with |
| --- | --- |
| Branches, calculations, normalization | Unit test |
| Required order (check duplicate → hash) | Unit test with `InOrder` |
| HTTP mapping, JPQL queries | Slice test |
| Repository pass-through | No unit test |

### The Arrange, Act, Assert structure of a test
Each test has three parts: set up, call one behaviour and check the result. BDD calls them Given, When, Then. The test name states the expected outcome.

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

### Differences between stub, mock, spy and fake
A **stub** returns prepared data to the code, while a **mock** checks whether a call happened. `MockitoExtension` turns on strict stubs, so an unused stub fails the test.

| Kind | Mockito |
| --- | --- |
| Stub | `when(..).thenReturn(..)` |
| Mock | `verify(..)`, `never()` |
| Spy | `doReturn(..).when(spy).m()` |
| Fake | Hand-written `InMemoryUserRepository` |

### Evaluating a test suite with mutation testing
Coverage only tells you which lines ran. **Mutation testing** changes the code and looks for a failing test; the usual tool is PIT.

```mermaid
flowchart TD
  A["PIT edits code: > to >="] --> B["Rerun the test suite"]
  B --> C{"Any test fails?"}
  C -->|"Yes"| D["Mutant killed"]
  C -->|"No"| E["Mutant survives: a test is missing"]
```

### Remember
- Don't mock value objects, DTOs, records or entities.
- Put third-party SDKs behind your own interface and mock that.
- Inject a `Clock` to test time instead of calling `Instant.now()` directly.
- Unit tests can't detect race conditions. Use a UNIQUE constraint to block duplicate data.
### Interview points
- How does a mock differ from a stub? → A stub supplies data, a mock checks calls.
- What if bugs get past 85% coverage? → Run mutation testing and write tests for the surviving mutants.
- Should you mock `RestClient`? → No, wrap it in an adapter and test the adapter with WireMock.
### Common mistakes
- Tests that only check the value they just stubbed, so they catch no bugs.
- Writing `when(spy.get(0))`, which runs the real method while stubbing.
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

AI writes 40 tests for `DiscountService` in under a minute. Coverage is 92%, CI is green, and the PR is approved quickly. Some time later, another PR changes `>=` to `>` at the 500,000 đ threshold. All 40 tests stay green. Customers who spend exactly 500,000 đ lose their discount for two weeks, until someone calls to ask.

Open the suite and you find it tries an order of 100,000 and one of 1,000,000. Those two give the same result whichever comparison is used. The place most likely to go wrong, right around 500,000, isn't touched by any test.

## Check test quality by breaking the code

When I review tests, I pick a line in the main code, imagine deleting it or flipping its sign, and look for the test that would fail. If I can't find one, that line isn't checked, whatever the coverage says, because coverage only records that the line ran.

After a few rounds you recognise the tests that are always green. One kind tells the mock to return a user, calls the service, then checks that it got that same user. It only checks the value it supplied itself. Another uses `any()` or `anyString()` everywhere, so code that passes the wrong id still matches. Another only checks that something "was called" and never looks at the result.

PIT automates exactly this kind of check. It makes small changes in the code, such as `>=` to `>`, reruns the tests, and lists the changes no test noticed. This is called mutation testing. It takes a long time, so I keep it for packages that deal with money and run it at night. The list it produces is also a very good thing to hand to an AI to write the missing tests.

## Which code needs unit tests and which needs integration tests

A unit test runs in a few milliseconds because there is no Spring to start and no database. It suits the places where code has to decide: how big a discount, how to normalise this email, whether to check for duplicates before hashing the password.

A method that only calls a repository and returns the result has no decision to check. What can go wrong there is the query, a column name or the JSON it returns, and a mock can't tell you anything about those. Leave them to [slice tests and Testcontainers](https://steelreed.com/en/posts/test-spring-boot-slice-va-testcontainers/). For a service that is mostly CRUD, having more integration tests than unit tests is normal.

## Writing a JUnit and Mockito test with Arrange, Act, Assert

The example below signs up an account with an email that already exists. It has three parts, prepare, call and check, usually called Arrange, Act, Assert.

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

        verify(encoder, never()).encode(any());          // fails if hashing runs before the check
        verify(users, never()).save(any());
    }
}
// fails without trim/toLowerCase (the stub doesn't match), fails if check and hash swap places
```

I tried breaking the service in two ways. Without the trimming and lowercasing, the mock no longer recognises the email, there is no exception, and the test fails. With the password hashed first, Mockito reports `NeverWantedButInvoked`. The test catches both because of two small details: the email going in is deliberately messy, and the mock accepts only one exact string.

The name is worth some effort too. When CI is red, it is the first line you read, so let it say what was expected.

Spring Boot 4 uses JUnit 6 and Mockito 5, and the code above runs there just as it does on JUnit 5. In tests that load Spring, `@MockBean` has been removed; use `@MockitoBean`.

## When to mock and when to use real objects

I only mock things that make a test slow or reach outside, and whose interface the team wrote: a repository, a notification sender. For `Money`, DTOs and entities, just `new` the real thing. Mock `Money`, and you are only checking a number you set up yourself, while the addition inside never runs. Put someone else's SDK behind an interface of your own and mock that.

If something only feeds data to the code, tell it what to return (a stub) and check the final result. Save `verify` for when the call itself is the result, such as a mail being sent or nothing being saved. Verify everything, and each change to how the code is written inside turns a pile of tests red with nothing actually wrong.

Mockito also fails a test when a `when` line is never used. It is a little annoying, but it tells you the test and the code have drifted apart. Delete the extra line; don't add `lenient()` to turn the error off.

## Exercises

### Exercise 1: 100% coverage with no boundary value test

The AI tests `boolean isEligible(long amount) { return amount >= 500_000; }` and reports "100% line and branch coverage":

```java
@Test void smallOrderIsNotEligible() { assertThat(service.isEligible(100_000)).isFalse(); }
@Test void largeOrderIsEligible()    { assertThat(service.isEligible(1_000_000)).isTrue(); }
```

What changes to the code would these two tests miss? Add exactly what is missing.

::::deep[Solution to Exercise 1]
Changing `>=` to `>` gets through. So does moving the threshold to 400,000 or 600,000. Coverage is still 100% because both branches run.

```java
@ParameterizedTest
@CsvSource({"499999, false", "500000, true"})
void eligibilityStartsExactlyAtThreshold(long amount, boolean expected) {
    assertThat(service.isEligible(amount)).isEqualTo(expected);
}
```

The `500000, true` row catches the `>` and a threshold that moved up. The `499999, false` row catches one that moved down.
::::

### Exercise 2: A flaky test caused by Instant.now()

`tokenExpiresAfterSevenDays` fails about 1 in 50 CI runs and passes on a rerun: `expected: false but was: true`. The service calls `Instant.now()`, and the test creates the token with `Instant.now().plus(Duration.ofDays(7))`. Why, and how do you fix it?

::::deep[Solution to Exercise 2]
The test and the service look at the clock at two different moments. Usually they are very close, but when CI is slow or GC steps in between, a comparison right at the 7-day mark comes out the other way. Rerunning until it is green only hides it.

Pass a `Clock` into the service through its constructor. Production uses `Clock.systemUTC()`, tests use `Clock.fixed(...)`, and `Clock.offset(fixed, Duration.ofDays(8))` jumps past the expiry. Now that time stands still, you can also add a test at the exact moment of expiry, which nobody dared to write before.
::::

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
