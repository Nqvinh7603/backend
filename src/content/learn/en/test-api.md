---
title: Testing the API
goal: Check the status codes, the JSON and the login rules of a controller automatically, without starting the server.
minutes: 40
---

Delete the `@Valid` in `ExpenseController` and run `ExpenseServiceTest`. It is still green, although the API now accepts an amount of -5. A unit test calls `service.create(...)` directly, while `@Valid`, status codes, JSON and login rules only take effect when Spring handles a request. Put `@Valid` back, then write tests for this part.

## Use @WebMvcTest to start only the web layer

**`@WebMvcTest` starts only the web layer of the app, so the test needs no database.**

A test that starts just one part of the app like this is called a slice test.

| Present, as real code | Absent |
| --- | --- |
| The controller, `ApiExceptionHandler`, reading and writing JSON, `@Valid` | The service (replaced by a mock), repositories, the database, Tomcat |

The fake requests have to carry the details of a logged-in user. Add this library to `pom.xml` and reload Maven:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security-oauth2-resource-server-test</artifactId>
    <scope>test</scope>
</dependency>
```

The `scope` is `test`: the library is there only while tests run and is not packaged into the app.

## Write controller tests with MockMvcTester

**Each test sends a fake request with `MockMvcTester`, then compares the status code, the headers and the JSON.**

Create `ExpenseControllerTest.java` next to `ExpenseServiceTest`:

```java
package com.example.expenses.expense;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

// ...

// Only the web layer: this controller, the exception handler and the security rules. No service, no database.
@WebMvcTest(ExpenseController.class)
@Import(SecurityConfig.class)
class ExpenseControllerTest {

    @Autowired
    private MockMvcTester mvc;

    @MockitoBean
    private ExpenseService expenseService;

    // The security rules need one to start. The tests never decode a real token: jwt() puts the user in directly.
    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void createsAnExpense() {
        when(expenseService.create(eq(1L), any()))
                .thenReturn(new ExpenseResponse(7L, LocalDate.of(2026, 12, 20), "Pho bo", 45_000, null));

        assertThat(mvc.post().uri("/api/expenses").with(user(1))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}
                        """))
                .hasStatus(HttpStatus.CREATED)
                .hasHeader(HttpHeaders.LOCATION, "/api/expenses/7")
                .bodyJson().isLenientlyEqualTo("""
                        {"id": 7, "spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}
                        """);
    }

    @Test
    void listsEveryInvalidField() {
        assertThat(mvc.post().uri("/api/expenses").with(user(1))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"spentOn": "2026-12-20", "note": " ", "amount": -5}
                        """))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().extractingPath("$.errors[*].field").asArray()
                .containsExactlyInAnyOrder("note", "amount");

        verifyNoInteractions(expenseService);
    }

    @Test
    void answers401WithoutAToken() {
        assertThat(mvc.get().uri("/api/expenses")).hasStatus(HttpStatus.UNAUTHORIZED);

        verifyNoInteractions(expenseService);
    }

    private RequestPostProcessor user(long id) {
        return jwt().jwt(token -> token.subject(Long.toString(id)));
    }
}
```

| Code | What it does |
| --- | --- |
| `@WebMvcTest` | Creates the beans of the web layer |
| `@Import(SecurityConfig.class)` | Adds your own login rules |
| `@Autowired` | Puts the bean of this type into the field |
| `@MockitoBean` | Creates a mock as a bean, in place of the real service |
| `eq(1L)`, `any()` | Exactly 1, any value |
| `with(user(1))` | A request from the user with id 1 |
| `isLenientlyEqualTo` | Compares only the fields you write down |
| `$.errors[*].field` | The `field` of every element in the `errors` array |
| `verifyNoInteractions` | Checks that the mock was never called |

Leave out `@MockitoBean` and the controller has no `ExpenseService`, so every test is red with a very long message. Search it for `No qualifying bean`:

```text
No qualifying bean of type 'com.example.expenses.expense.ExpenseService' available
```

Older code on the web says `@MockBean`; Spring Boot 4 removed that annotation.

## MockMvcTester calls the filters and DispatcherServlet directly

**The fake request goes through the same security filters and `DispatcherServlet` as the real app; only Tomcat and the network are missing.**

```mermaid
flowchart LR
    A["Test"] -->|"fake request"| B["Security filters"]
    B -->|"allowed in"| C["DispatcherServlet"]
    C -->|"valid JSON"| D["ExpenseController"]
    D --> E["Mock ExpenseService"]
    B -->|"401"| A
    C -->|"400"| A
```

- `MockMvcTester` opens no port. It creates a request object in memory.
- One difference from the real app: `jwt()` puts the user into the request and skips the token's signature and expiry.
- The beans are shared by the whole class. After each test, Spring clears what you set up with `when(...)` on `@MockitoBean` mocks.

## @Import SecurityConfig to test your own login rules

**Without `@Import(SecurityConfig.class)`, the test runs with Spring Boot's default rules and yours are never checked.**

`@WebMvcTest` does not load your `@Configuration` classes. Finding no rules, Spring Boot turns on default ones, and those also ask for a login on every path. So if you delete the `@Import` line, the 401 test stays green.

To see it for yourself, in `SecurityConfig`, change `.anyRequest().authenticated()` to `.anyRequest().permitAll()` for a moment:

- Without `@Import`: the 401 test stays green, and nobody knows the API is open to all.
- With `@Import`: it is red.

```text
[HTTP status code]
expected: 401
 but was: 500
```

It is a 500 because the request reached the controller, which has no user details to read.

## Your turn

1. Write the test `answers404WhenTheExpenseDoesNotExist`. Set up the mock to throw when it is called:

```java
when(expenseService.get(1L, 99L)).thenThrow(new NotFoundException("Expense 99 not found"));
```

2. Send `GET /api/expenses/99` with `user(1)`. Check that the status is `HttpStatus.NOT_FOUND`, and `$.detail` equals `Expense 99 not found`.
3. Run `./mvnw test -Dtest=ExpenseControllerTest`. You must see:

```text
Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
```

4. Repeat the `permitAll()` experiment above, with and without `@Import`. Then change it back to `authenticated()` and run until it is green. If you forget, your real API lets everyone in without a login.

## Check yourself

::::deep[Why does `listsEveryInvalidField` also check that the service was not called?]
The 400 only describes the answer. That line makes sure invalid data is stopped before it reaches the service, so nothing gets saved.
::::

::::deep[These tests are green. Can you be sure that an expired token is refused?]
No. `jwt()` skips the step that reads the token, and `JwtDecoder` is a mock. That part has to be tried with a real token and the whole app.
::::

::::deep[The test for creating an expense gets id 7 back. Where does the 7 come from?]
From the `when(...).thenReturn(...)` set up on the mock. This test only checks that the controller turns the result of the service into a 201, a `Location` header and the right JSON.
::::

## When an interviewer asks

:::interview[What is the difference between @WebMvcTest and @SpringBootTest?]{level=junior}
**`@WebMvcTest` starts only the web layer, with mocks for the services. `@SpringBootTest` starts the whole app.**

I use `@WebMvcTest` for status codes, JSON, validation and access rules, because it is fast. It does not load my security configuration by itself, so I have to `@Import` it, otherwise I am testing Spring Boot's default rules. For a few important flows I use `@SpringBootTest` with a real database.
:::
