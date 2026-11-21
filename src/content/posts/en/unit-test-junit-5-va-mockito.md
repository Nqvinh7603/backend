---
title: "Unit testing with JUnit 5 and Mockito: test decisions, not wiring"
description: "Why developers write their own tests, the test pyramid and its critics, what to unit-test, AAA, JUnit 5/6 (@Nested, @ParameterizedTest, AssertJ), Mockito (mocks, stubs, spies, fakes, verify, InOrder, ArgumentCaptor, strict stubs), injecting a Clock, reviewing AI-written tests and mutation testing."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [unit-test, junit, mockito, test-pyramid, mutation-testing]
---

> **Testing in Spring Boot** series: **1. Unit testing with JUnit and Mockito** · [2. Slice tests and Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers)

A good unit test catches a business-logic bug in milliseconds and lets you refactor without fear; a bad one just mirrors the code and breaks every time the implementation changes. This post shows how to pick what is worth testing, write it with JUnit 5/6 and Mockito, and review a test suite an AI generated. The running example is the real `UserServiceTest` from a Spring Boot 4 lab (6 tests, all passing).

:::summary
- Tests exist to catch **regressions** and to let you **refactor safely**, not to "prove the code correct".
- Unit tests are for **decisions** (branches, calculations, normalisation, required ordering); **wiring** (HTTP mapping, queries, config) belongs to slice/integration tests.
- Shape of every test: Arrange – Act – Assert, one behaviour per test, a name that states the expected outcome.
- Mockito: stub to **feed data in**, verify to **check side effects**; don't verify everything.
- `MockitoExtension` enables strict stubs: an unused stub fails the test, which keeps tests lean.
- Trap #1: the test stays green when you delete the logic. Ask "which test goes red if I delete this line?"; measure with mutation testing, not with coverage %.

**Picture it:** a unit test checks each gear on the bench with a fake stand in place of the machine; it can't tell you the assembled machine runs, that's the integration test's job.
:::

**At a glance:**

```mermaid
flowchart TD
  A{"What is the code?"} -->|"Decisions"| B["Unit test"]
  A -->|"Wiring"| C["Slice or integration test"]
  B --> D["Arrange, Act, Assert"]
  D --> E["Stub supplies data"]
  D --> F["Verify side effects"]
  E --> G{"Delete logic, test red?"}
  F --> G
  G -->|"No"| H["Useless test"]
  G -->|"Yes"| I["Measure with mutation testing"]
```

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

## 1. Why developers write their own tests

**Key idea:** automated tests are a safety net for change: every edit reruns hundreds of scenarios in seconds. Their value grows with how often the code changes, not with how many test lines you have.

- **Regression**: fixing bug A breaks feature B. An old test goes red on your machine, before QA ever sees it.
- **Safe refactoring**: change the internal structure while behaviour stays the same; tests written against behaviour stay green.
- **Living documentation**: a name like `rejectsDuplicateEmailWithoutHashingOrSaving` states a business rule more precisely than a wiki page.
- **Bug fixes start with a test**: write a test that reproduces the bug (red), fix it (green), and that bug can't come back.

Not worth unit-testing: getters/setters, code that only forwards a call, a prototype you'll throw away. Manual and exploratory testing still matter for UX; automation is for what repeats.

## 2. The test pyramid and its critics

**Key idea:** the pyramid (many unit, fewer integration, very few E2E) is a cost principle, not a mandatory ratio. In a REST service that is mostly CRUD, most of the risk sits where you touch the DB and HTTP, so integration tests take a bigger share.

| Kind | Runs in | Catches | Cost |
| --- | --- | --- | --- |
| Unit | ms, no Spring, no DB | logic errors, branches, normalisation | cheap, easy to debug |
| Slice / integration | 100s of ms – seconds | JSON mapping, validation, queries, transactions, security | medium |
| E2E | seconds – minutes | end-to-end flow with real UI/infrastructure | expensive, often flaky |

The 70/20/10 split in the course material is a template for logic-heavy systems. Two common critiques:

- **Testing trophy** (Kent C. Dodds): the centre of gravity is integration, because it buys the most confidence per hour of writing.
- **Testing honeycomb** (Spotify, for microservices): few isolated unit tests, many tests at the service boundary with a real DB.

A practical rule: complex logic gets thorough unit tests; "load from DB, map, return JSON" gets slice/integration tests ([part 2](/en/posts/test-spring-boot-slice-va-testcontainers)).

## 3. What to test at unit level

**Key idea:** a unit test pays off when the method makes a **decision**: a branch, a calculation, a normalisation, a required ordering. The check: "if I delete this logic, does a test go red?"

The course says "a service with no logic makes unit tests pointless" and uses `findById(id).orElseThrow(...)` as the example. That example actually **has** a branch (found / not found); it is just trivial and sits right on the wiring. A clearer rule:

- **Unit-test**: business rules (reject a duplicate email), data transformation (normalise email, hash password), meaningful ordering (check for duplicates before hashing), calculations (price, tax, expiry date).
- **Don't unit-test**: a method that calls the repository and returns; annotation mapping; JPQL queries. Mocking the repository there only checks that the code calls... what it calls.

:::pitfall[Mirror tests: the test repeats the implementation]{level=mid}
The symptom: the test stubs `repo.findById(1)` to return `user`, calls `service.get(1)`, asserts the result is `user` and verifies `repo.findById(1)` was called once. It is green for every implementation, right or wrong in business terms, and red when you switch to `findWithRolesById` even though behaviour didn't change. It costs maintenance and catches no bug. Delete it, or replace it with a slice test against a real DB.
:::

## 4. Shape of a test: AAA and naming

**Key idea:** each test has three blocks: Arrange (set up), Act (call exactly one behaviour), Assert (check the result); BDD calls them Given–When–Then. The name states the behaviour and the outcome, not the method name.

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

- One test, one reason to fail. Several asserts are fine as long as they describe one behaviour.
- No `if` or loops inside a test; for many inputs use a parameterized test.
- Name it `does_X_when_Y` or as an English sentence; use `@DisplayName` when you want another language in the report.

## 5. JUnit 5/6: the everyday parts

**Key idea:** JUnit Jupiter gives you `@Test`, lifecycle with `@BeforeEach`, grouping with `@Nested`, and many inputs with `@ParameterizedTest`; prefer AssertJ for readable assertions. Spring Boot 4 brings JUnit 6, but the Jupiter API is unchanged, so JUnit 5 code runs as is.

| Feature | Use it for |
| --- | --- |
| `@BeforeEach` / `@AfterEach` | rebuild the fixture per test (JUnit creates a **new instance** per test) |
| `@BeforeAll` (static) | expensive shared setup: a container, a big file |
| `@Nested` + `@DisplayName` | group tests by method or by situation |
| `@ParameterizedTest` + `@ValueSource` / `@CsvSource` / `@MethodSource` | one rule, many inputs |
| `assertThrows` / `assertThatThrownBy` | check the exception and its message |
| `@Disabled`, `@Tag("slow")` | switch off with a reason, select groups to run |

```java
@ParameterizedTest
@ValueSource(strings = {"AN@EXAMPLE.DEV", "  an@example.dev  ", "An@Example.Dev"})
void normalizesEmailVariants(String email) {
    when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);
    var r = new CreateUserRequest("An", email, "plain-pass-1", null);
    assertThatThrownBy(() -> service.create(r)).isInstanceOf(DuplicateResourceException.class);
}
```

The stub only matches `"an@example.dev"`. If the service forgets `trim()` or `toLowerCase`, the stub returns the default `false` and the test goes red: this test really checks the normalisation.

::::deep[JUnit 6 in Spring Boot 4, AssertJ and some less-used features]
- **JUnit 6** (shipped with Spring Boot 4): requires Java 17+, aligns the Platform/Jupiter/Vintage modules on one version number, uses JSpecify for nullness. Jupiter annotations and `Assertions` keep their names. Things to watch when upgrading: JUnit 4 tests need the separate Vintage engine (Boot hasn't bundled it since 2.4, and JUnit 6 deprecates it), and old third-party extensions may need new versions.
- **AssertJ** comes with `spring-boot-starter-test`: `assertThat(list).extracting(User::getEmail).containsExactly(...)`, `assertThat(opt).isPresent()`, clearer failure messages than `assertEquals`.
- `@TestInstance(Lifecycle.PER_CLASS)`: one instance for the whole class, allows non-static `@BeforeAll`, but state leaks between tests.
- `@RepeatedTest(100)` to hunt flaky tests; `@Timeout` to stop a hanging test.
- `assertAll(...)` runs every assertion and reports all failures instead of stopping at the first.
::::

## 6. Mockito: mocks, stubs, spies, fakes

**Key idea:** a test double stands in for a dependency. A **stub** returns canned data, a **mock** records calls so you can verify them, a **spy** wraps a real object, a **fake** is a real but simplified implementation (a repository backed by a `HashMap`). Mockito creates mocks, stubs and spies; fakes you write yourself.

| Kind | Purpose | Mockito |
| --- | --- | --- |
| Stub | provide indirect input | `when(repo.exists(..)).thenReturn(true)` |
| Mock | check indirect output (side effects) | `verify(repo).save(..)`, `never()` |
| Spy | real object, override a few methods | `spy(realObject)`, `doReturn(..).when(spy).m()` |
| Fake | simple but working logic | hand-written `InMemoryUserRepository` |

The tools the lab uses most:

- `thenAnswer(inv -> inv.getArgument(0))`: `save` returns the entity it was given, like JPA does.
- `verify(x, never())`, `verifyNoInteractions(encoder)`: check what must **not** happen (failing early means no hashing, no saving).
- `InOrder`: ordering that matters to the business (check duplicate → hash → save).
- `ArgumentCaptor` to grab the object that was passed and assert several fields; `argThat(...)` for a short condition right inside `verify`.

```java
ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
verify(users).save(saved.capture());
assertThat(saved.getValue().getPassword()).isEqualTo("{bcrypt}hash");
assertThat(saved.getValue().getEmail()).isEqualTo("an@example.dev");
```

:::tradeoff[ArgumentCaptor or argThat]{level=mid}
- `argThat(u -> !u.getPassword().equals("plain"))`: short, fits inside `verify`/`InOrder`, but on failure it only says "argument didn't match", not which field was wrong.
- `ArgumentCaptor`: longer, but asserting field by field with AssertJ gives clear failure messages.

Habit: `argThat` for a single condition inside an ordering check; a captor when checking several fields of the saved object.
:::

:::til[MockitoExtension turns on strict stubs: an unused stub fails the test]{level=mid}
With `@ExtendWith(MockitoExtension.class)`, Mockito runs in strict-stubs mode. A `when(...)` that is never used throws `UnnecessaryStubbingException`, and calling a stubbed method with different arguments reports `PotentialStubbingProblem`. Annoying at first, but useful: an unused stub usually means a copy-pasted test, or the code took a different branch without the test noticing. Use `lenient()` only for shared stubs that are deliberately optional.
:::

::::deep[What not to mock, and injecting a Clock to test time]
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

## 7. Lab: UserServiceTest

**Key idea:** `UserService.create` makes three decisions: normalise the email, reject a duplicate before paying for a BCrypt hash, and store only the hashed password. Six tests, each catching one specific wrong implementation.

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

Running `mvn test`: these 6 tests pass in about 0.25 s without starting Spring. The test uses `@Mock` for `UserRepository` and `PasswordEncoder` and `@InjectMocks UserService`. Constructor injection keeps this simple: no Spring, no reflection ([IoC and DI](/en/posts/ioc-va-dependency-injection)).

:::pitfall[A unit test can't see the race between the duplicate check and the save]{level=mid}
`existsByEmail` then `save` is check-then-act: two parallel requests both see "not there" and both save. A mock will never show this. The real guard is the **UNIQUE constraint** in the DB, and mapping `DataIntegrityViolationException` to 409 must be tested against a real DB ([part 2](/en/posts/test-spring-boot-slice-va-testcontainers)).
:::

::::deep[The full UserServiceTest]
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

## 8. Reviewing AI-written tests, coverage and mutation testing

**Key idea:** AI writes tests fast and syntactically right, but often produces mirror tests, covers only the happy path and over-verifies. Review with "does it go red if I delete the logic?", and measure test strength with mutation testing rather than coverage %.

Checklist for reviewing a unit-test suite:

- Which **one** line of logic, when deleted or flipped, turns each test red? If you can't name it, the test is useless.
- Mocks in the right place: only dependencies, never the class under test, never records/DTOs.
- Error branches and early returns have `never()` / `verifyNoInteractions`?
- Transformed data (hashing, normalisation) checked with a captor or `argThat`?
- Edge cases: null, empty, whitespace, letter case, boundaries (0, max), time (use a `Clock`).
- Independence: green when run alone or in another order; no dependence on the machine's clock, time zone or locale.

:::pitfall[High coverage does not mean good tests]{level=mid}
The course gives a scale where "70–80% is good". Coverage only measures lines/branches that **ran**, not whether anything was **checked**: a test that calls `service.create(req)` and asserts nothing still gives 100% line coverage. Use coverage as a floor to find code nobody touches, not as a target. Branch coverage beats line coverage, and the mutation score beats both.
:::

::::deep[Mutation testing with PIT]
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

## Exercises

1. Write unit tests for `RefreshTokenService.rotate` in the lab using Mockito and a fixed `Clock`: (a) a valid token is revoked and a new token in the same family is saved; (b) reusing a revoked token revokes the whole family and throws `InvalidRefreshTokenException`; (c) a token expiring exactly at `expiresAt` is rejected.
2. For each of your tests, write down which line of code, if deleted, turns it red.

::::deep[Solution to exercise 1 (sketch)]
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

## Remember

- Explain why the test pyramid is a cost principle and when integration tests should take the biggest share.
- Tell decisions (unit test) from wiring (slice/integration test) inside a service.
- Tell stubs, mocks, spies and fakes apart, and pick `verify`, `never`, `InOrder` or a captor correctly.
- Know why strict stubs fail on unused stubs, and why you don't mock value objects or third-party libraries.
- Answer "we have 90% coverage, are our tests good?" with mutation testing.

## Interview questions

### Junior

:::interview[What is the difference between a mock and a stub?]{level=junior}
**A stub feeds data into the code under test; a mock is used to check what the code called (side effects).**

In Mockito the same object can play both roles: `when(repo.exists(..)).thenReturn(true)` is a stub, `verify(repo).save(..)` uses it as a mock. Rule of thumb: stub queries, verify commands; don't verify calls that only fetch data.
:::

:::interview[What is AAA?]{level=junior}
**Arrange – Act – Assert: set up data and dependencies, call exactly one behaviour, then check the result.**

Separating the three blocks makes a test read like a scenario and keeps "one test, one behaviour". BDD calls the same idea Given – When – Then.
:::

:::interview[What are the main differences between JUnit 4 and JUnit 5?]{level=junior}
**JUnit 5 splits into Platform (runs tests) + Jupiter (the new API) + Vintage (runs old JUnit 4 tests), replaces the single `@RunWith` runner with `@ExtendWith` extensions that compose, and has parameterized, nested and dynamic tests built in.**

- Renames: `@Before/@After` → `@BeforeEach/@AfterEach`, `@BeforeClass` → `@BeforeAll`, `@Ignore` → `@Disabled`, `@Test(expected=...)` → `assertThrows(...)` (which returns the exception so you can check its message).
- Extensions: `@ExtendWith({MockitoExtension.class, SpringExtension.class})` together; JUnit 4 allows only one `@RunWith`.
- `@ParameterizedTest` + `@CsvSource`/`@MethodSource`, `@Nested` to group cases by context, `@TestFactory` to generate tests at runtime, `@Tag` to filter.
- Spring Boot 2.4+ dropped Vintage from the test starter; an old project with JUnit 4 tests must add `junit-vintage-engine` so they still run, then migrate gradually.
:::

:::interview[What is TDD? Do you write tests first for everything?]{level=junior}
**TDD is a short red → green → refactor loop: write a failing test for the next behaviour, write the least code that makes it pass, then clean up while the test stays green.**

- The main gain isn't coverage but design: you must call the code from a test before it exists, so APIs stay small and dependencies get injected.
- It fits best for business logic with clear rules (pricing, order state transitions, validation) and for bug fixes: write the test that reproduces the bug first.
- It fits poorly while you're still exploring (spikes, trying a library, UI): experiment, then write tests once the shape is clear.
- An honest answer: "I use TDD for business rules and every bug fix; for integration code I write the test right after, as a slice test or with Testcontainers."
:::

### Mid

:::interview[When should you unit-test a service method, and when not?]{level=mid}
**Unit-test it when it makes decisions (branches, calculations, normalisation, ordering); not when it only forwards calls to the repository.**

For pure wiring, mocking the repository just restates the implementation and breaks on refactoring. Cover that with `@DataJpaTest` or an integration test against a real DB. The check: does a test go red if I delete this logic?
:::

:::interview[When do you use an ArgumentCaptor?]{level=mid}
**When you need to check the object passed to a dependency, especially one the code builds internally (an entity whose password is hashed before saving).**

The captor grabs the real argument so you can assert each field with clear messages. `argThat` is shorter for a single condition, especially inside `InOrder`.
:::

:::interview[Why does Mockito throw UnnecessaryStubbingException, and how do you handle it?]{level=mid}
**Because `MockitoExtension` runs strict stubs and a `when(...)` was never used by the code. Usually delete the stub rather than turning the check off.**

An unused stub hints at a copy-pasted test or a branch that changed. Use `lenient()` only for shared stubs in `@BeforeEach` that are deliberately optional.
:::

:::interview[How do you test code that depends on the current time?]{level=mid}
**Inject a `java.time.Clock` instead of calling `Instant.now()` directly; tests pass `Clock.fixed` or `Clock.offset`.**

That lets you check boundaries like "expires exactly now" without `Thread.sleep` and without depending on the CI machine's time zone.
:::

:::interview[How do a mock and a spy differ? Why use `doReturn(...).when(...)` instead of `when(...).thenReturn(...)` with a spy?]{level=mid}
**A mock is entirely fake: unstubbed methods return defaults (`null`, 0, an empty list). A spy wraps a real object: unstubbed methods run the real code. With a spy, `when(spy.method())` calls the real method while stubbing, which may throw or cause side effects; `doReturn(x).when(spy).method()` doesn't call it.**

```java
List<String> spy = Mockito.spy(new ArrayList<>());
// when(spy.get(0)).thenReturn("a");   // IndexOutOfBoundsException: the real get(0) runs
doReturn("a").when(spy).get(0);        // the real get(0) is not called
```

- `doReturn/doThrow/doNothing().when(mock).voidMethod()` is also the only way to stub a `void` method.
- A spy fits legacy code that is hard to split when you only want to intercept one method; if you need spies often, the class does too much, so extract a dependency and mock that.
- In Spring: `@MockitoBean` replaces a bean with a mock, `@MockitoSpyBean` wraps the real bean (Boot 3.4+, replacing `@MockBean`/`@SpyBean`).
:::

### Senior

:::interview[The team has 85% coverage but bugs still slip through. How do you assess the test suite?]{level=senior}
**Coverage only says code ran, not that it was checked. I'd run mutation testing (PIT) on the packages with important logic and read the surviving mutants.**

- Look for tests without asserts, mirror tests, happy-path-only tests.
- Check where the escaped bugs live: logic (missing unit tests) or wiring (missing integration tests against real DB/HTTP).
- Change the goal from coverage % to: every bug fix comes with a reproducing test, and critical logic keeps a stable mutation score.
:::

:::interview[Would you mock RestTemplate or a payment SDK in a unit test?]{level=senior}
**No, I don't mock types I don't own. I wrap them behind my own interface (an adapter), mock that interface in unit tests, and test the adapter with an integration test using WireMock or a sandbox.**

Mocking the library only checks that the code calls the API the way I assume it behaves; when the library changes behaviour (timeouts, error codes) the test stays green while production breaks.
:::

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

---

Notes based on Hỏi Dân IT course material, rewritten and extended in my own words.
