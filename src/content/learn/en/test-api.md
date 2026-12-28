---
title: Testing the API
goal: Check the status codes, the JSON and the login rules of a controller automatically, without starting the server.
minutes: 40
---

Open `ExpenseController`, delete the `@Valid` in front of `ExpenseRequest`, and run `ExpenseServiceTest`. It is still green. But from now on the API accepts an amount of -5, and no test has noticed.

A unit test calls `service.create(...)` directly, while `@Valid` sits in the controller and has an effect only when Spring handles a request. The same goes for status codes, JSON and the login rules. Put `@Valid` back first, then write tests for this part.

## Use @WebMvcTest to start only the web layer

Starting the whole app would need a database. Spring lets you start one part, or slice, of the app, and a test like that is called a slice test. `@WebMvcTest(ExpenseController.class)` starts only the web layer: that controller, `ApiExceptionHandler`, the reading and writing of JSON, and `@Valid` are all real code. Services, repositories, the database and Tomcat are absent, so the service has to be a mock.

The fake requests in these tests have to carry the details of a logged-in user. Add this library to `pom.xml` and reload Maven:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security-oauth2-resource-server-test</artifactId>
    <scope>test</scope>
</dependency>
```

The `scope` says `test`: the library is there only while tests run and is not packaged into the app.

## Write controller tests with MockMvcTester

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

Four annotations tell Spring what to prepare:

- `@WebMvcTest` creates the beans of the web layer.
- `@Import(SecurityConfig.class)` adds your own login rules to it. Later you will try without this line.
- `@Autowired` puts the bean of this type into the field. `MockMvcTester` is the tool that sends fake requests.
- `@MockitoBean` creates a mock and registers it as a bean, so Spring gives it to the controller in place of the real service.

Inside the methods, `eq(1L)` means exactly 1 and `any()` means any value. `with(user(1))` says this request comes from the user with id 1. `isLenientlyEqualTo` compares only the fields you write down. `$.errors[*].field` takes the `field` of every element in the `errors` array. `verifyNoInteractions` checks that the mock was never called.

Leave out `@MockitoBean` and every test is red, with a very long message. Search it for `No qualifying bean`:

```text
No qualifying bean of type 'com.example.expenses.expense.ExpenseService' available
```

The controller needs an `ExpenseService` that the web layer does not have. Older code on the web says `@MockBean`; Spring Boot 4 removed that annotation.

## MockMvcTester calls the filters and DispatcherServlet directly

```mermaid
flowchart LR
    A["Test"] -->|"fake request"| B["Security filters"]
    B -->|"allowed in"| C["DispatcherServlet"]
    C -->|"valid JSON"| D["ExpenseController"]
    D --> E["Mock ExpenseService"]
    B -->|"401"| A
    C -->|"400"| A
```

`MockMvcTester` opens no port. It creates a request object in memory and directly calls the security filters and the `DispatcherServlet`, the same parts that run in the real app. So annotations, JSON and error answers are really tested, and only Tomcat and the network are missing.

One more part differs from the real app: `jwt()` puts the user into the request directly and skips the signature and the expiry of the token.

The beans are created once and shared by the whole class. After each test, Spring clears whatever you set up with `when(...)` on the `@MockitoBean` mocks.

## @Import SecurityConfig to test your own login rules

Delete the line `@Import(SecurityConfig.class)` and run. Every test is still green, `answers401WithoutAToken` included, so the line looks unnecessary.

In fact `@WebMvcTest` does not load your `@Configuration` classes. When Spring Boot finds the security library and no rules, it turns on default ones, and those also ask for a login on every path. The 401 test is green because of Spring Boot's rules. Yours never ran.

To see it for yourself, let everybody in without a login for a moment: in `SecurityConfig`, change `.anyRequest().authenticated()` to `.anyRequest().permitAll()`. Without `@Import`, the 401 test stays green and nobody knows the API is open to all. With `@Import`, it is red:

```text
[HTTP status code]
expected: 401
 but was: 500
```

It is a 500 because the request reached the controller, and the controller has no user details to read.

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
