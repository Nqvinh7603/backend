---
title: "Unit tests when AI writes them for you: test decisions, not wiring (JUnit and Mockito)"
description: "AI can generate dozens of green tests in seconds; the question is whether they go red when the logic is wrong. What to unit-test, AAA, JUnit 5/6, Mockito (stubs, mocks, spies, fakes, strict stubs, ArgumentCaptor), injecting a Clock, how to review AI-written tests, and measuring with mutation testing instead of coverage."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [unit-test, junit, mockito, test-pyramid, mutation-testing]
---

> **Testing in Spring Boot** series: **1. Unit testing with JUnit and Mockito** · [2. Slice tests and Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers)

:::summary
```mermaid
flowchart TD
  A{"What is the code?"} -->|"Decision"| B["Unit test"]
  A -->|"Wiring"| C["Slice or integration test"]
  B --> G{"Delete the logic: red?"}
  G -->|"No"| H["Useless test"]
  G -->|"Yes"| I["Keep it, measure with mutation testing"]
```

- A test is worth something when it **goes red if behaviour is wrong**; a test that's green for every implementation is useless.
- Unit tests are for **decisions** (branches, calculations, normalisation, ordering); **wiring** goes to slice/integration tests.
- Stub to **feed data in**, verify to **check side effects**; don't mock value objects or third-party libraries.
- Coverage measures lines executed, not lines checked; mutation testing (PIT) measures a suite's strength.
- AI writes tests fast but often writes mirror tests and skips boundary values; the reviewer asks "which test goes red if I delete this line?".

**Read on if:** your team lets AI generate tests, and coverage is high but bugs still slip through.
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

## 1. The real problem

An AI generates 40 tests for `DiscountService`: 92% coverage, green CI. A week later a PR changes `>=` to `>` at the 500,000 VND discount threshold; no test goes red. Customers spending exactly 500,000 VND lose their discount for two weeks. The tests only tried 100,000 and 1,000,000, and verified exactly the calls the code already made.

## 2. Why green tests still let bugs through

**Key idea:** a test catches a bug only if at least one wrong implementation turns it red. A test that repeats the implementation, or never touches a boundary value, is green for right and wrong code alike.

```mermaid
flowchart LR
  M["Change >= to >"] --> T["Run the suite again"]
  T --> R{"Any test red?"}
  R -->|"Yes"| K["Bug caught"]
  R -->|"No"| L["Bug reaches production"]
```

| Weak test | Why it stays green | How to spot it |
| --- | --- | --- |
| Mirror test | stub `findById`, call, assert you got what you stubbed | no branch or calculation is checked |
| No boundary values | only values far from the threshold | no 499,999, 500,000 |
| Over-broad stubs | `any()` matches every argument, wrong ids included | `anyString()`, `any()` everywhere |
| Verify instead of assert | checks "was called", not the result | `verify(...)` with no `assertThat` |
| Mocked value objects | the test checks the mock, not the logic | `mock(Money.class)` |

This isn't Java-specific: Jest, Python's `unittest.mock` and Go's gomock all let you write exactly these tests. AI learns from existing code, so it writes them very fast.

## 3. Mental model

**Key idea:** pick the kind of test by where the risk is; for every test, name one line of code whose deletion turns it red.

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Unit test (no Spring) | business branches, pricing, normalisation, required ordering | a method that only calls a repository and returns |
| Slice / integration test | JSON mapping, JPQL queries, transactions, UNIQUE constraints | pure logic that's already unit-tested |
| Mock (Mockito) | dependencies you own: repositories, a `Notifier` | value objects, DTOs, records, the class under test |
| Hand-written fake | many tests need a repository with state | you only need one return value |
| `verify` / `never()` | the side effect is the outcome: saved, mailed, not hashed | queries: assert the result instead |
| Mutation testing (PIT) | packages with important logic, run nightly | every commit across the whole repo (too slow) |
| Coverage threshold | a minimum floor, finding untouched code | a target for judging quality |

## 4. In Java

**Key idea:** AAA, one behaviour per test, stubs with concrete values, assert the result and also what must **not** happen.

```java
@ExtendWith(MockitoExtension.class)                   // strict stubs: an unused stub fails the test
class UserServiceTest {
    @Mock UserRepository users;
    @Mock PasswordEncoder encoder;
    @InjectMocks UserService service;

    @Test
    void rejectsDuplicateEmailWithoutHashingOrSaving() {
        when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);   // Arrange

        assertThatThrownBy(() -> service.create(req))                             // Act + Assert
                .isInstanceOf(DuplicateResourceException.class);
        verify(users, never()).save(any());
        verifyNoInteractions(encoder);                    // BCrypt is slow: don't hash for a rejected request
    }

    @ParameterizedTest
    @ValueSource(strings = {"AN@EXAMPLE.DEV", "  an@example.dev  ", "An@Example.Dev"})
    void normalizesEmailVariants(String email) {
        when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);  // matches only the normalised email
        var r = new CreateUserRequest("An", email, "plain-pass-1", null);
        assertThatThrownBy(() -> service.create(r)).isInstanceOf(DuplicateResourceException.class);
    }
}
```

Spring Boot 4 brings JUnit 6 and Mockito 5; the Jupiter API is unchanged, so JUnit 5 code runs without edits. Other languages: Go writes table-driven tests with fakes behind interfaces; Jest has `jest.fn()` and `toHaveBeenCalledWith`; C# uses xUnit with Moq or NSubstitute.

::::deep[Why developers write their own tests]
Tests are a safety net for change; their value grows with how often the code changes, not with the number of test lines.

| Benefit | Meaning |
| --- | --- |
| **Regression** | Fixing A breaks B: a test goes red on your machine |
| **Safe refactoring** | Change the internals, tests stay green |
| **Living documentation** | A name like `rejectsDuplicateEmailWithoutHashingOrSaving` |
| **Bug fix via test** | Reproducing test goes red first, then fix |

Not worth unit-testing: getters/setters, code that only forwards a call, a throwaway prototype.

Every edit reruns hundreds of scenarios in seconds, before QA ever sees it. Tests written against behaviour stay green through refactoring, and a test that reproduces a bug (red, then green) keeps that bug from coming back. Manual and exploratory testing still matter for UX; automation is for what repeats.
::::

::::deep[The test pyramid and its critics]
The pyramid is a cost principle, not a mandatory ratio; in a CRUD service integration tests take a bigger share.

| Kind | Runs in | Catches | Cost |
| --- | --- | --- | --- |
| Unit | ms, no Spring, no DB | logic errors, branches, normalisation | cheap, easy to debug |
| Slice / integration | 100s of ms – seconds | JSON mapping, validation, queries, transactions, security | medium |
| E2E | seconds – minutes | end-to-end flow with real UI/infrastructure | expensive, often flaky |

Complex logic gets thorough unit tests; "load from DB, map, return JSON" gets slice/integration tests ([part 2](/en/posts/test-spring-boot-slice-va-testcontainers)).

- The pyramid: many unit, fewer integration, very few E2E. The common 70/20/10 split is a template for logic-heavy systems.
- In a REST service that is mostly CRUD, most of the risk sits where you touch the DB and HTTP.
- **Testing trophy** (Kent C. Dodds): the centre of gravity is integration, because it buys the most confidence per hour of writing.
- **Testing honeycomb** (Spotify, for microservices): few isolated unit tests, many tests at the service boundary with a real DB.
::::

::::deep[What to test at unit level, and mirror tests]
Unit-test only methods that make a **decision**; the check: "if I delete this logic, does a test go red?"

| Unit-test | Don't unit-test |
| --- | --- |
| Business rules (reject a duplicate email) | A method that calls the repository and returns |
| Data transformation (normalise email, hash password) | Annotation mapping |
| Meaningful ordering (check duplicates before hashing) | JPQL queries |
| Calculations (price, tax, expiry date) | |

:::pitfall[Mirror tests: the test repeats the implementation]{level=mid}
Stub `repo.findById(1)` to return `user`, call `service.get(1)`, assert `user`: green for every implementation, catches no bug. Delete it or replace it with a slice test against a real DB.
:::

- You often hear "a service with no logic makes unit tests pointless", with `findById(id).orElseThrow(...)` as the example. That example actually **has** a branch (found / not found); it is just trivial and sits right on the wiring.
- Mocking the repository in a forwarding method only checks that the code calls... what it calls.
- A mirror test usually also verifies `repo.findById(1)` was called once. It goes red when you switch to `findWithRolesById` even though behaviour didn't change: maintenance cost with no bug caught.
::::

::::deep[Shape of a test: AAA and naming]
Arrange – Act (exactly one behaviour) – Assert, a.k.a. Given–When–Then; the name states behaviour and outcome, not the method name.

```java
@Test
void rejectsDuplicateEmailWithoutHashingOrSaving() {
    // Arrange (Given): the email already exists
    when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);

    // Act + Assert (When/Then): rejected, not hashed, not saved
    assertThatThrownBy(() -> service.create(req))
            .isInstanceOf(DuplicateResourceException.class)
            .hasMessageContaining("an@example.dev");
    verify(users, never()).save(any());
    verifyNoInteractions(encoder);
}
```

- One test, one reason to fail; no `if` or loops, use a parameterized test for many inputs.
- Name it `does_X_when_Y`; use `@DisplayName` when you want another language in the report.
::::

::::deep[JUnit 5/6: the everyday parts]
Spring Boot 4 brings JUnit 6 but the Jupiter API is unchanged; prefer AssertJ for readable assertions.

| Feature | Use it for |
| --- | --- |
| `@BeforeEach` / `@AfterEach` | rebuild the fixture (a **new instance** per test) |
| `@Nested` + `@DisplayName` | group tests by method or situation |
| `@ParameterizedTest` + `@ValueSource` / `@CsvSource` / `@MethodSource` | one rule, many inputs |
| `assertThrows` / `assertThatThrownBy` | check the exception and its message |

```java
@ParameterizedTest
@ValueSource(strings = {"AN@EXAMPLE.DEV", "  an@example.dev  ", "An@Example.Dev"})
void normalizesEmailVariants(String email) {
    when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);
    var r = new CreateUserRequest("An", email, "plain-pass-1", null);
    assertThatThrownBy(() -> service.create(r)).isInstanceOf(DuplicateResourceException.class);
}
```

The stub only matches `"an@example.dev"`: if the service forgets `trim()` or `toLowerCase`, the stub returns `false` and the test goes red.

- `@BeforeAll` (static): expensive shared setup (a container, a big file). `@Disabled`, `@Tag("slow")`: switch off with a reason, select groups to run.
- JUnit Jupiter gives you `@Test`, lifecycle with `@BeforeEach`, grouping with `@Nested`, many inputs with `@ParameterizedTest`; JUnit 5 code runs on JUnit 6 as is.
- **JUnit 6** (shipped with Spring Boot 4): requires Java 17+, aligns the Platform/Jupiter/Vintage modules on one version number, uses JSpecify for nullness. Jupiter annotations and `Assertions` keep their names. Things to watch when upgrading: JUnit 4 tests need the separate Vintage engine (Boot hasn't bundled it since 2.4, and JUnit 6 deprecates it), and old third-party extensions may need new versions.
- **AssertJ** comes with `spring-boot-starter-test`: `assertThat(list).extracting(User::getEmail).containsExactly(...)`, `assertThat(opt).isPresent()`, clearer failure messages than `assertEquals`.
- `@TestInstance(Lifecycle.PER_CLASS)`: one instance for the whole class, allows non-static `@BeforeAll`, but state leaks between tests.
- `@RepeatedTest(100)` to hunt flaky tests; `@Timeout` to stop a hanging test.
- `assertAll(...)` runs every assertion and reports all failures instead of stopping at the first.
- So `normalizesEmailVariants` really checks the normalisation.
::::

::::deep[Mockito: mocks, stubs, spies, fakes, what not to mock, injecting a Clock]
A stub feeds data, a mock records calls to verify, a spy wraps a real object, a fake is a simple implementation you write.

| Kind | Purpose | Mockito |
| --- | --- | --- |
| Stub | provide indirect input | `when(repo.exists(..)).thenReturn(true)` |
| Mock | check indirect output (side effects) | `verify(repo).save(..)`, `never()` |
| Spy | real object, override a few methods | `spy(realObject)`, `doReturn(..).when(spy).m()` |
| Fake | simple but working logic | hand-written `InMemoryUserRepository` |

Everyday tools: `verify(x, never())`, `verifyNoInteractions(encoder)` for what must **not** happen; `InOrder` for ordering (check duplicate → hash → save); `ArgumentCaptor` to assert the saved object.

```java
ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
verify(users).save(saved.capture());
assertThat(saved.getValue().getPassword()).isEqualTo("{bcrypt}hash");
assertThat(saved.getValue().getEmail()).isEqualTo("an@example.dev");
```

:::tradeoff[ArgumentCaptor or argThat]{level=mid}
`argThat` is short for one condition inside `verify`/`InOrder`, but on failure it doesn't say which field was wrong. A captor is longer but asserts field by field clearly: use it when checking several fields of the saved object.
:::

:::til[MockitoExtension turns on strict stubs: an unused stub fails the test]{level=mid}
A `when(...)` that is never used throws `UnnecessaryStubbingException`; it usually means a copy-pasted test or a changed branch. Use `lenient()` only for shared stubs that are deliberately optional.
:::

- `thenAnswer(inv -> inv.getArgument(0))`: `save` returns the entity it was given, like JPA does. `argThat(...)` for a short condition right inside `verify`.
- A test double stands in for a dependency; a fake is a real but simplified implementation (a repository backed by a `HashMap`). Mockito creates mocks, stubs and spies; fakes you write yourself.
- `verify(x, never())` covers early-failure branches: no hashing, no saving.
- `argThat(u -> !u.getPassword().equals("plain"))`: on failure only says "argument didn't match". `ArgumentCaptor` asserts field by field with AssertJ. Habit: `argThat` for a single condition inside an ordering check.
- Strict stubs run with `@ExtendWith(MockitoExtension.class)`. Calling a stubbed method with different arguments reports `PotentialStubbingProblem`. Annoying at first, but useful.

**Don't mock:**

- **Value objects, DTOs, records, entities**: build real ones with constructors. Mocking `User` to stub `getEmail()` makes the test long and brittle.
- **Types you don't own** (`RestTemplate`, `JdbcTemplate`, third-party SDKs): mocking them only checks that you call the API the way *you think* it works. Wrap it behind an interface of your own (an adapter) and mock that; test the adapter with an integration test (WireMock, Testcontainers).
- **The class under test**: if you need to spy on it to stub an internal method, the class does too much.
- **Statics and `final`**: Mockito 5 can mock them (inline mock maker), but needing to is a sign the design is hard to test.

**Time:** code that calls `Instant.now()` directly can't test "the token expires after 7 days". The lab injects a `Clock`:

```java
@Bean Clock clock() { return Clock.systemUTC(); }       // production

// in a test
Clock fixed = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
var service = new RefreshTokenService(tokens, props, fixed);
// expired? use Clock.offset(fixed, Duration.ofDays(8))
```

Same for `UUID`/`SecureRandom`: inject a supplier if the test needs a fixed value.
::::

::::deep[Lab: the full UserServiceTest]
`UserService.create` makes three decisions (normalise the email, reject duplicates before hashing, store only the hash); each test catches one wrong implementation.

Code under test (Spring Boot 4.0.3, Java 21):

```java
@Transactional
public UserResponse create(CreateUserRequest req) {
    String email = req.email().trim().toLowerCase(Locale.ROOT);
    if (users.existsByEmailIgnoreCase(email)) {
        throw new DuplicateResourceException("User", "email", email);
    }
    User saved = users.save(new User(req.name().trim(), email, passwordEncoder.encode(req.password()), req.gender()));
    return UserResponse.from(saved);
}
```

| Test | Wrong implementation it catches |
| --- | --- |
| `savesNormalizedEmailAndEncodedPassword` | stores the raw password, forgets to normalise email/name |
| `checksDuplicateBeforeSaving` (InOrder) | hashes before checking (pays ~100 ms of BCrypt for a rejected request) |
| `rejectsDuplicateEmailWithoutHashingOrSaving` | still saves on duplicate, still calls the encoder |
| `normalizesEmailVariants` ×3 | duplicate check sensitive to case or whitespace |

`mvn test`: these 6 tests pass in about 0.25 s without starting Spring.

:::pitfall[A unit test can't see the race between the duplicate check and the save]{level=mid}
`existsByEmail` then `save` is check-then-act; a mock never shows it. The real guard is the **UNIQUE constraint**, tested against a real DB ([part 2](/en/posts/test-spring-boot-slice-va-testcontainers)).
:::

The test uses `@Mock` for `UserRepository` and `PasswordEncoder` and `@InjectMocks UserService`. Constructor injection keeps this simple: no Spring, no reflection ([IoC and DI](/en/posts/ioc-va-dependency-injection)).

The race: two parallel requests both see "not there" and both save. Mapping `DataIntegrityViolationException` to 409 must be tested against a real DB.

```java
@ExtendWith(MockitoExtension.class)   // strict stubs: an unused when(...) fails the test
class UserServiceTest {
    @Mock UserRepository users;
    @Mock PasswordEncoder encoder;
    @InjectMocks UserService service;

    CreateUserRequest req = new CreateUserRequest(" An ", "An@Example.dev", "plain-pass-1", User.Gender.FEMALE);

    @Nested
    @DisplayName("create()")
    class Create {
        @Test
        void savesNormalizedEmailAndEncodedPassword() {
            when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(false);
            when(encoder.encode("plain-pass-1")).thenReturn("{bcrypt}hash");
            when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

            var result = service.create(req);

            ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
            verify(users).save(saved.capture());
            assertThat(saved.getValue().getPassword()).isEqualTo("{bcrypt}hash");
            assertThat(saved.getValue().getEmail()).isEqualTo("an@example.dev");
            assertThat(result.name()).isEqualTo("An");
        }

        @Test
        void checksDuplicateBeforeSaving() {
            when(users.existsByEmailIgnoreCase(any())).thenReturn(false);
            when(encoder.encode(any())).thenReturn("h");
            when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

            service.create(req);

            InOrder order = inOrder(users, encoder);
            order.verify(users).existsByEmailIgnoreCase("an@example.dev");
            order.verify(encoder).encode("plain-pass-1");
            order.verify(users).save(argThat(u -> !u.getPassword().equals("plain-pass-1")));
        }

        @Test
        void rejectsDuplicateEmailWithoutHashingOrSaving() {
            when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);

            assertThatThrownBy(() -> service.create(req))
                    .isInstanceOf(DuplicateResourceException.class)
                    .hasMessageContaining("an@example.dev");
            verify(users, never()).save(any());
            verifyNoInteractions(encoder);     // BCrypt is slow: do not pay for it on a rejected request
        }

        @ParameterizedTest
        @ValueSource(strings = {"AN@EXAMPLE.DEV", "  an@example.dev  ", "An@Example.Dev"})
        void normalizesEmailVariants(String email) {
            when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);
            var r = new CreateUserRequest("An", email, "plain-pass-1", null);
            assertThatThrownBy(() -> service.create(r)).isInstanceOf(DuplicateResourceException.class);
        }
    }
}
```

Note: the `@Nested` class is non-static, so it can use the outer `users` and `req` fields. Surefire reports these under the group name `create()` (6 tests, 0 failures).
::::

::::deep[Reviewing AI-written tests, coverage and mutation testing with PIT]
AI often writes mirror tests, only the happy path and over-verifies; review with "does it go red if I delete the logic?"

| Review question | What to check |
| --- | --- |
| Which line, deleted or flipped, turns it red? | Can't name one: the test is useless |
| Mocks in the right place? | Only dependencies; never the class under test, records/DTOs |
| Error branches, early returns? | `never()` / `verifyNoInteractions` present |
| Transformed data (hashing, normalisation)? | Checked with a captor or `argThat` |
| Edge cases, independence? | null, boundaries, time; green in any order |

:::pitfall[High coverage does not mean good tests]{level=mid}
Coverage measures what **ran**, not what was **checked**: calling `service.create(req)` with no assert still gives 100% line coverage. Use it as a floor, not a target.
:::

The rest of the checklist: edge cases (null, empty, whitespace, letter case, boundaries (0, max), time via a `Clock`); independence (green when run alone or in another order, no dependence on the machine's clock, time zone or locale).

AI writes tests fast and syntactically right; the issue is strength. A common scale says "70–80% is good" for coverage, but coverage only helps find code nobody touches. Branch coverage beats line coverage, and the mutation score beats both.

Mutation testing changes your code slightly (flips `>` to `>=`, removes a method call, returns `null`); each change is a **mutant**, and the tests run again. A red test "kills" the mutant; if the tests stay green the mutant "survives", meaning a behaviour change went unnoticed.

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <!-- add pitest-junit5-plugin as a plugin dependency -->
  <configuration>
    <targetClasses><param>dev.lab.hr.user.*</param></targetClasses>
  </configuration>
</plugin>
```

`mvn org.pitest:pitest-maven:mutationCoverage` produces an HTML report. Example with `UserService.create`: without `normalizesEmailVariants`, the mutant "drop `toLowerCase`" would survive while line coverage stays at 100%. PIT is slow (it reruns tests many times), so run it on packages with important logic or nightly, not on every commit. I haven't run PIT on this lab; the mutant example above is reasoned from how the tests are written.
::::

::::deep[Practice: unit-test RefreshTokenService.rotate]
1. Write unit tests for `RefreshTokenService.rotate` in the lab using Mockito and a fixed `Clock`: (a) a valid token is revoked and a new token in the same family is saved; (b) reusing a revoked token revokes the whole family and throws `InvalidRefreshTokenException`; (c) a token expiring exactly at `expiresAt` is rejected.
2. For each of your tests, write down which line of code, if deleted, turns it red.

```java
@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {
    @Mock RefreshTokenRepository tokens;
    Clock clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
    JwtProperties props = new JwtProperties("c2VjcmV0LXNlY3JldC1zZWNyZXQtc2VjcmV0LTMyYnl0ZXMh",
            "test", Duration.ofMinutes(15), Duration.ofDays(7));
    RefreshTokenService service;
    User user = new User("A", "a@x.dev", "h", User.Gender.OTHER);

    @BeforeEach void setUp() { service = new RefreshTokenService(tokens, props, clock); }

    @Test
    void reuseOfRevokedTokenRevokesFamily() {
        var old = new RefreshToken("hash", "fam-1", user, clock.instant().plusSeconds(60));
        old.revoke(clock.instant());
        when(tokens.findByTokenHash(RefreshTokenService.sha256("raw"))).thenReturn(Optional.of(old));

        assertThatThrownBy(() -> service.rotate("raw")).hasMessageContaining("reuse");
        verify(tokens).revokeFamily("fam-1", clock.instant());
        verify(tokens, never()).save(any());
    }

    @Test
    void tokenExpiringExactlyNowIsRejected() {
        var t = new RefreshToken("hash", "fam-1", user, clock.instant());   // expiresAt == now
        when(tokens.findByTokenHash(any())).thenReturn(Optional.of(t));
        assertThatThrownBy(() -> service.rotate("raw")).hasMessageContaining("expired");
    }
}
```

The test lives in package `dev.lab.hr.auth` because `RefreshToken`'s constructor is package-private. Test (b) goes red if `revokeFamily` is removed; test (c) goes red if `!isAfter(now)` becomes `isBefore(now)`. This solution follows the lab code but was not run; the real flow is covered by the integration test in part 2.
::::

::::deep[References]
Checked November 2026:

- [JUnit 6.0.0 release notes](https://docs.junit.org/6.0.0/release-notes/) (September 30, 2025): Java 17+, one version number for Platform/Jupiter/Vintage, JSpecify, the Vintage engine is deprecated.
- [Spring Boot 4.0 dependency versions](https://docs.spring.io/spring-boot/4.0/appendix/dependency-versions/coordinates.html): Boot 4.0 manages `junit-jupiter` 6.0.x and `mockito-core` 5.x.
- [Mockito 5.0.0](https://github.com/mockito/mockito/releases/tag/v5.0.0): the default mock maker switched to inline (can mock `final` and static).
- [Spring Boot 4.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide): `@MockBean` and `@SpyBean` removed; use Spring Framework's [`@MockitoBean`, `@MockitoSpyBean`](https://docs.spring.io/spring-framework/reference/testing/annotations/integration-spring/annotation-mockitobean.html) (since 6.2).
::::

## 5. Working with AI

**Key idea:** let AI do the typing part of testing; you keep the decisions: what to test, which boundary values, and whether the test goes red when the logic is wrong.

**Give to AI:** list a method's branches and boundary values, write AAA skeletons and test data, migrate old `@MockBean` to `@MockitoBean`, read a PIT report and propose tests for surviving mutants.

**Check in AI-written code:**

- [ ] Each test names a line whose deletion or inversion turns it red; try it by hand or run PIT.
- [ ] Boundary values are there (the threshold, threshold minus one, 0, empty, null), not just "nice" values.
- [ ] Stubs use concrete values; `any()` only where the argument truly doesn't matter.
- [ ] No `mock(...)` of records, DTOs, entities or the class under test; no `lenient()` to silence strict stubs.
- [ ] Time comes through an injected `Clock`; no `Instant.now()` or `Thread.sleep` in tests.
- [ ] No `@MockBean`/`@SpyBean` left (removed in Spring Boot 4).

Reviewing whole PRs opened by an agent (risk levels, automated gates): [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

**Sample prompt:**

```text
Write JUnit 6 + Mockito unit tests for DiscountService.isEligible (Java 21).
Before writing: list every branch and boundary value (threshold 500_000: 499_999, 500_000, 500_001, 0, negative).
Stub with concrete values, no any(); don't mock records or DTOs.
For each test, add one line: "red if <which change in the code>".
Don't change production code.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement: find surviving mutants in AI-written tests, pick a test type, read a flaky test.

### Exercise 1: Review tests with "100% coverage"

The AI tests `boolean isEligible(long amount) { return amount >= 500_000; }` and reports "100% line and branch coverage". Which mutant survives? Add exactly the test that's missing.

```java
@Test void smallOrderIsNotEligible() { assertThat(service.isEligible(100_000)).isFalse(); }
@Test void largeOrderIsEligible()    { assertThat(service.isEligible(1_000_000)).isTrue(); }
```

::::deep[Solution to exercise 1]
The "change `>=` to `>`" mutant (PIT's conditional boundary) survives: `100_000` and `1_000_000` give the same answer in both versions. Coverage is 100% because both branches run, but the threshold itself is never touched.

Add a test right at the boundary:

```java
@ParameterizedTest
@CsvSource({"499999, false", "500000, true"})
void eligibilityStartsExactlyAtThreshold(long amount, boolean expected) {
    assertThat(service.isEligible(amount)).isEqualTo(expected);
}
```

`500000, true` kills the `>` mutant; `499999, false` kills a mutant that moves the threshold to `>= 499_999`. The `500_000` should be a named constant shared by code and tests.
::::

### Exercise 2: Pick the kind of test

`CourseService.findActiveCourses(teacherId)` only calls `courses.findByTeacherIdAndStatusOrderByCreatedAtDesc(teacherId, ACTIVE)` and maps to DTOs. The AI proposes: (A) a unit test with a mocked repository that verifies the method is called with the right arguments; (B) `@DataJpaTest` with Testcontainers PostgreSQL, inserting real rows and checking the result. Choose, give your reasons, and say what would change your choice.

::::deep[Solution to exercise 2]
Pick **B**. The risk is in the query derived from the method name (the right status, the right order) and in the mapping, both wiring; test (A) is a mirror test, green even if the method name filters the wrong column.

Switch to **A** when the service makes real decisions: hiding unapproved courses from learners but showing them to admins, or pricing by promotion. Then unit-test the decision and leave the query to a slice test ([part 2](/en/posts/test-spring-boot-slice-va-testcontainers)).
::::

### Exercise 3: Read an incident

`RefreshTokenServiceTest.tokenExpiresAfterSevenDays` fails about 1 run in 50 on CI and passes on rerun. Log: `expected: false but was: true`. The service calls `Instant.now()` to compare with `expiresAt`; the test builds the token with `Instant.now().plus(Duration.ofDays(7))` and then calls the service. Diagnose, say what you do now, and fix the root cause.

::::deep[Solution to exercise 3]
**Diagnosis:** the test and the service read the clock at two different moments; when the CI machine is slow or a GC pause lands in between, the gap is enough to flip a comparison at the boundary. A test that depends on the machine clock is flaky.

**Now:** track it with a ticket; don't add `@RepeatedTest` or a retry just to make it green.

**Root fix:** inject a `Clock` into the service (`Clock.systemUTC()` in production); the test uses `Clock.fixed(...)` and `Clock.offset(fixed, Duration.ofDays(8))` to cross the boundary deterministically, plus a test exactly at `expiresAt`. Hunt for more flakiness with `@RepeatedTest(100)` before merging.
::::

## Remember

- [ ] The test pyramid is a cost principle; in a CRUD service integration tests take the biggest share.
- [ ] Unit tests for decisions, slice/integration tests for wiring.
- [ ] Tell stubs, mocks, spies and fakes apart; pick `verify`, `never`, `InOrder` or a captor correctly.
- [ ] Strict stubs fail the test on an unused stub.
- [ ] Don't mock value objects or third-party libraries; inject a `Clock` for time.
- [ ] "90% coverage, are our tests good?": answer with mutation testing.
- [ ] Review AI-written tests: each names the line that turns it red, boundary values are there, no `any()` stubs everywhere.

Further reading for the AI era: [Evaluating LLM output](/en/posts/danh-gia-output-llm), golden sets and LLM-as-judge when the output is free text.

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
