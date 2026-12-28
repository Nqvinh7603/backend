---
title: Unit tests
goal: Let the machine re-check the rules of your app every time you change the code.
minutes: 35
---

You change one line in `ExpenseService`. To find out whether you broke anything, you send every request in `requests.http` again and read every answer. By the tenth time you start skipping a few, and the bug gets in exactly where you skipped.

## In plain words

A **unit test** is a Java method that tries out a small part of the app and compares the result with what you expect. If they match, it goes green. If not, it goes red and tells you what is different.

The "small part" here is one class running alone: no server, no database. That is why dozens of tests finish in a few seconds, and you can run them after every change.

## Try it

One method that compares is enough for a first test:

```java run
import java.time.LocalDate;

public class Main {
    static boolean isFuture(LocalDate day, LocalDate today) {
        return day.isAfter(today);
    }

    static void check(String name, boolean expected, boolean actual) {
        if (expected != actual) {
            throw new AssertionError(name + ": expected " + expected + ", got " + actual);
        }
        IO.println("Passed: " + name);
    }

    public static void main(String[] args) {
        LocalDate today = LocalDate.of(2026, 12, 21);
        check("today is not in the future", false, isFuture(today, today));
        check("tomorrow is in the future", true, isFuture(today.plusDays(1), today));
    }
}
```

```output
Passed: today is not in the future
Passed: tomorrow is in the future
```

In the project, three libraries do this with less code. `spring-boot-starter-webmvc-test` in your `pom.xml` has been bringing them in since day one:

| Library | Job |
| --- | --- |
| **JUnit** | Finds the tests, runs them, reports green or red |
| **AssertJ** | Compares results with `assertThat` |
| **Mockito** | Creates stand-in objects, called **mocks** |

`ExpenseService` needs three repositories, and a real repository needs a database. So we hand it mocks instead.

Create `ExpenseServiceTest.java` in `src/test/java/com/example/expenses/expense`:

```java
package com.example.expenses.expense;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

// ...

class ExpenseServiceTest {

    // 18:30 on 20 December in UTC is already 01:30 on 21 December in Vietnam.
    private final Clock clock =
            Clock.fixed(Instant.parse("2026-12-20T18:30:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    private final ExpenseRepository expenses = mock(ExpenseRepository.class);
    private final CategoryRepository categories = mock(CategoryRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final ExpenseService service = new ExpenseService(expenses, categories, users, clock);

    @Test
    void acceptsAnExpenseOfToday() {
        when(expenses.save(any())).thenAnswer(call -> call.getArgument(0));

        ExpenseResponse created = service.create(1L, request(LocalDate.of(2026, 12, 21), null));

        assertThat(created.spentOn()).isEqualTo("2026-12-21");
        assertThat(created.amount()).isEqualTo(45_000);
    }

    @Test
    void rejectsAnExpenseOfTomorrow() {
        assertThatExceptionOfType(InvalidFieldException.class)
                .isThrownBy(() -> service.create(1L, request(LocalDate.of(2026, 12, 22), null)))
                .withMessage("must not be in the future")
                .satisfies(e -> assertThat(e.getField()).isEqualTo("spentOn"));

        verifyNoInteractions(expenses);
    }

    private ExpenseRequest request(LocalDate spentOn, Long categoryId) {
        return new ExpenseRequest(spentOn, "Pho bo", 45_000L, categoryId);
    }
}
```

- `import static` lets you call a `static` method without the class name in front.
- `@Test` (`org.junit.jupiter.api`): JUnit reads this label when it runs, to know which methods are tests.
- `mock(...)`: an object with all the methods of `ExpenseRepository` and nothing inside. Until you tell it otherwise, a method returns `null`, `0` or an empty list, depending on its type.
- `when(...).thenAnswer(...)` tells the mock: whoever calls `save` with anything gets that same thing back.
- `isThrownBy`: the code in the lambda must throw exactly this kind of exception.
- `verifyNoInteractions(expenses)`: nobody called the repository, so nothing was saved.

**See the test fail first.** Open `ExpenseService` and, in `create`, turn the line `rejectFutureDate(request.spentOn());` into a comment. Click the green triangle next to the name of the test class. `rejectsAnExpenseOfTomorrow` goes red:

```text
Expecting actual throwable to be an instance of:
  com.example.expenses.common.InvalidFieldException
but was:
  java.lang.NullPointerException: Cannot invoke "com.example.expenses.expense.Expense.getCategory()" because "expense" is null
```

Read it closely: the test waited for an `InvalidFieldException` that never came. With no rule in the way, the code went on to `save`, and the mock had no instructions, so it returned `null`. The test is red because **the rule is missing**, which is exactly what it is there to notice. Red because you mistyped a date would tell you nothing.

Put the line back and run again: both are green.

## Inside the machine

JUnit is only a program that calls your methods. A test that finishes without throwing has passed. Here it is in miniature:

```java run
import java.util.LinkedHashMap;
import java.util.Map;

public class Main {
    static void check(int expected, int actual) {
        if (expected != actual) {
            throw new AssertionError("expected " + expected + ", got " + actual);
        }
    }

    public static void main(String[] args) {
        Map<String, Runnable> tests = new LinkedHashMap<>();
        tests.put("adds two expenses", () -> check(65_000, 60_000 + 5_000));
        tests.put("takes 10 percent off", () -> check(90_000, 100_000 - 10));
        tests.put("splits by three", () -> check(20_000, 60_000 / 3));

        for (String name : tests.keySet()) {
            try {
                tests.get(name).run();
                IO.println("GREEN " + name);
            } catch (Throwable e) {
                IO.println("RED   " + name + ": " + e.getMessage());
            }
        }
    }
}
```

```output
GREEN adds two expenses
RED   takes 10 percent off: expected 90000, got 99990
GREEN splits by three
```

`Runnable` is an interface that ships with Java and has one method, `run()`. `Throwable` is the parent of every kind of error. One red test does not stop the ones after it.

The real JUnit also creates **a new `ExpenseServiceTest` object for every `@Test` method**. So each test gets fresh mocks, untouched by the instructions of the test before.

There is no Spring here. The service receives everything through its constructor, so `new ExpenseService(...)` is all it takes. Time comes in the same way: in the test, `Clock` stands still at 1:30 in the morning of 21 December, so "tomorrow" is always the 22nd.

## Common mistakes

**Reading the real time in the code.** Change `LocalDate.now(clock)` to `LocalDate.now()` and run again. From 22 December 2026 on, `rejectsAnExpenseOfTomorrow` is red, because the 22nd is no longer in the future. A test must give the same result whatever day you run it.

**A test that has never been red.** `assertThat(created.amount());` has no comparison after it, so it checks nothing and is always green. When an AI agent writes your tests, this matters even more: break one line of code and see whether any test goes red.

## Your turn

Write a third test, `rejectsACategoryOfAnotherUser`: user 1 puts an expense into category 9, which is not theirs.

1. Tell the mock: `when(categories.findByIdAndOwnerId(9L, 1L)).thenReturn(Optional.empty());`
2. Call `create` with 21 December and category `9L`. Expect an `InvalidFieldException` whose `getField()` is `categoryId`, and no call to the expense repository.
3. In `rejectFutureDate`, change `spentOn.isAfter(...)` to `!spentOn.isBefore(...)`. Run again: the "today" test must be red and say `must not be in the future`. The third test is red too, because the date stops it before it reaches the category. Put the code back.
4. Run it on the command line (Windows: `.\mvnw.cmd`):

```bash
./mvnw test -Dtest=ExpenseServiceTest
```

You are done when you see this line. You can ignore a few `WARNING` lines about Mockito loading an "agent".

```text
Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
```

## Check yourself

::::deep[Why not test the date rule by starting the whole app and sending a request?]
You would wait for the app to start, and it needs a database. When something fails, you still have to find out whether the cause is JSON, login, SQL or the rule. A red unit test leaves you one place to look.
::::

::::deep[What happens if you remove `when(expenses.save(any()))...` from the first test?]
`save` returns `null`, `ExpenseResponse.from` throws a `NullPointerException`, and the test is red. The code is fine. The test did not give the mock enough instructions.
::::

::::deep[Every unit test is green. Does that mean the app works?]
No. A mock does not know whether the SQL is right, whether the JSON can be read, or who may come in. The next two lessons take care of those.
::::

## When an interviewer asks

:::interview[How do you test a rule that depends on today's date?]{level=junior}
**I do not call `LocalDate.now()` directly. The service receives a `Clock` through its constructor, and the test passes in `Clock.fixed`.**

That lets the test hit the exact border between "today" and "tomorrow", time zone included, and give the same result on any day. I also make the test fail once before I trust it.
:::
