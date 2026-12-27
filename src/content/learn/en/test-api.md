---
title: Testing the API
goal: Check the status codes, the JSON and the login rules of a controller automatically, without starting the server.
minutes: 40
---

A unit test calls `service.create(...)` directly. It cannot tell whether the JSON can be read, whether an amount of -5 gets a 400, or whether somebody without a login is kept out. Those things live in annotations, and only Spring reads annotations.

## In plain words

A **slice test** starts one part of Spring and sends fake requests into it. Today we take the web slice: the real controller, with a mock for the service.

`@WebMvcTest(ExpenseController.class)` picks that slice:

| In the web slice | Not in it |
| --- | --- |
| `ExpenseController` | `ExpenseService`, repositories, database |
| `ApiExceptionHandler` | Your `@Configuration` classes, such as `SecurityConfig` |
| Reading and writing JSON, `@Valid` | Tomcat, port 8080 |
| The **default** login rules of Spring Boot | **Your** login rules |

Remember the last row. It is the trap of this lesson.

## Try it

**Step 1.** Add the library that lets a test pretend to be logged in to `pom.xml`, then reload Maven:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security-oauth2-resource-server-test</artifactId>
    <scope>test</scope>
</dependency>
```

`test` means it is used only when tests run and does not go into the app.

**Step 2.** Create `ExpenseControllerTest.java` next to `ExpenseServiceTest`:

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

The test support in Spring reads these labels before the first test runs:

- `@WebMvcTest`: create only the beans of the web slice.
- `@Import(SecurityConfig.class)`: add this class, because the web slice does not pick it up by itself.
- `@Autowired`: put the bean of this type into the field. `MockMvcTester` is what sends the fake requests.
- `@MockitoBean`: create a mock and make it a bean, so the controller has a service to receive.

Inside the methods:

- `eq(1L)` means "exactly 1", `any()` means "anything".
- `with(user(1))`: this request comes from user 1. `jwt()` puts the user in place directly. It does **not** check the signature or the expiry of any token.
- `isLenientlyEqualTo` compares only the fields you write down and ignores extra ones.
- `$.errors[*].field` takes the `field` of every element in the `errors` array.

## Inside the machine

```mermaid
flowchart LR
    A["Test"] -->|"fake request"| B["Security filters"]
    B -->|"allowed in"| C["DispatcherServlet"]
    C -->|"valid JSON"| D["ExpenseController"]
    D --> E["Mock ExpenseService"]
    B -->|"401"| A
    C -->|"400"| A
```

`MockMvcTester` opens no port. It creates a request object in memory and calls the filters and the `DispatcherServlet` directly, the same objects that run in the real app. So annotations, JSON and error handling are really tested. Only Tomcat and the network are missing.

The beans are created once and shared by all tests in the class. After each test, Spring clears the instructions of the `@MockitoBean` mocks.

## Common mistakes

**Forgetting `@Import(SecurityConfig.class)`.** Delete that line and run: everything is still green. When Spring Boot finds the security library it turns on default rules, and those also ask for a login on every path. The 401 test is green thanks to Spring Boot's rules, not yours.

To see it for yourself, change `.anyRequest().authenticated()` in `SecurityConfig` to `.anyRequest().permitAll()`, which opens the door to everyone:

| | The 401 test |
| --- | --- |
| Without `@Import` | Green, and nobody knows the door is open |
| With `@Import` | Red |

```text
[HTTP status code]
expected: 401
 but was: 500
```

It is a 500 because the request got through to the controller, and the controller has no user to read.

**Forgetting `@MockitoBean`.** Every test is red, with a very long message. Search it for `No qualifying bean`:

```text
No qualifying bean of type 'com.example.expenses.expense.ExpenseService' available
```

The controller needs an `ExpenseService` that the web slice does not have. Older code on the web says `@MockBean`. Spring Boot 4 removed that label.

## Your turn

1. Write the test `answers404WhenTheExpenseDoesNotExist`. Tell the mock:

```java
when(expenseService.get(1L, 99L)).thenThrow(new NotFoundException("Expense 99 not found"));
```

2. Send `GET /api/expenses/99` with `user(1)`. Expect `HttpStatus.NOT_FOUND`, and `$.detail` equal to `Expense 99 not found`.
3. Run `./mvnw test -Dtest=ExpenseControllerTest`. You must see:

```text
Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
```

4. Try the `permitAll()` experiment above, with and without `@Import`. Then **put `authenticated()` back** and run until it is green.

## Check yourself

::::deep[Why does `listsEveryInvalidField` also check that the service was not called?]
The 400 only describes the answer. That line makes sure invalid data is stopped before it reaches the service, so nothing gets saved.
::::

::::deep[These tests are green. Can you be sure that an expired token is refused?]
No. `jwt()` skips the step that reads the token, and `JwtDecoder` is a mock. That part has to be tried with a real token and the whole app.
::::

::::deep[The test for creating an expense gets id 7 back. Where does the 7 come from?]
From the instructions given to the mock. This test only checks that the controller turns the result of the service into a 201, a `Location` header and the right JSON.
::::

## When an interviewer asks

:::interview[What is the difference between @WebMvcTest and @SpringBootTest?]{level=junior}
**`@WebMvcTest` starts only the web layer, with mocks for the services. `@SpringBootTest` starts the whole app.**

I use `@WebMvcTest` for status codes, JSON, validation and access rules, because it is fast. It does not load my security configuration by itself, so I have to `@Import` it, otherwise I am testing the default rules. For a few important flows I use `@SpringBootTest` with a real database.
:::
