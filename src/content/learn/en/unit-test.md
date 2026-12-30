---
title: Unit tests
goal: Let the machine re-check the rules of your app every time you change the code.
minutes: 35
---

Your `requests.http` holds 22 requests. Each time you change a line in `ExpenseService`, you send them one by one to be sure nothing broke. By the tenth time you send only three or four, and the bug is in one you skipped.

## Write a method that compares results, the idea of unit tests

**A unit test is a method that tries out a small part of the app and compares the result with the expected one.**

Take one rule: an expense may not be dated in the future.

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

The "small part" is usually one class running alone, with no server and no database, so dozens of tests finish in a few seconds.

## Write a unit test for ExpenseService with JUnit and Mockito

**A real repository needs a database, so the test gives `ExpenseService` fake repositories made by Mockito.**

Such a fake object is called a mock: it has all the methods of a repository but no code behind them. Your `pom.xml` already has `spring-boot-starter-webmvc-test`, which includes JUnit to find and run the tests, AssertJ to compare results, and Mockito to create mocks.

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

| New here | Meaning |
| --- | --- |
| `import static` | Call a `static` method without the class name |
| `@Test` (`org.junit.jupiter.api`) | Tells JUnit which methods are tests |
| `mock(...)` | Creates a mock. Until you define a result, its methods return `null`, `0` or an empty list, depending on the type |
| `when(...).thenAnswer(...)` | Defines a result: `save` returns the same object it was given |
| `isThrownBy` | Checks that the code in the lambda throws this kind of exception |
| `verifyNoInteractions(expenses)` | Checks that the repository was not called, so nothing was saved |

Click the green triangle next to the class name to run them. Green means passed, red means failed.

## Break the code to see whether the unit test fails

**A test that is green from the start may not catch mistakes, so break the code once and see whether it goes red.**

In the method `create` of `ExpenseService`, turn the line `rejectFutureDate(request.spentOn());` into a comment and run again. `rejectsAnExpenseOfTomorrow` goes red:

```text
Expecting actual throwable to be an instance of:
  com.example.expenses.common.InvalidFieldException
but was:
  java.lang.NullPointerException: Cannot invoke "com.example.expenses.expense.Expense.getCategory()" because "expense" is null
```

With the rule gone, the code went on to `save`. The mock had no defined result and returned `null`, and calling a method on `null` threw a different error from the one the test expects. Uncomment the line and run again, and the test is green.

Some tests can never go red: `assertThat(created.amount());` is missing the comparison that should follow, so it checks nothing. Try out tests written by an AI in the same way, by breaking one line of code.

## Write a tiny JUnit to understand how it runs tests

**JUnit is only a program that calls each test method. A method that finishes without throwing has passed.**

In this miniature version, `Runnable` is an interface that ships with Java and has one method, `run()`, and `Throwable` is the parent of every kind of error:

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

The middle one is red and the one after it still runs. The real JUnit also creates a new `ExpenseServiceTest` object for every `@Test` method, so results defined for a mock in one test do not affect another.

## Use Clock.fixed to test a rule that depends on today's date

**Pass in a `Clock` that stands still, and the test gives the same result whatever day you run it.**

A `Clock` is an object that tells the current time, and the service receives it through its constructor. `Clock.fixed` in the test always returns 1:30 in the morning of 21 December 2026, so "tomorrow" is always the 22nd.

If the service called `LocalDate.now()` instead of `LocalDate.now(clock)`, then from 22 December 2026 on `rejectsAnExpenseOfTomorrow` would be red although nobody touched the code.

## Your turn

Write a third test, `rejectsACategoryOfAnotherUser`: user 1 puts an expense into category 9, which is not theirs.

1. Define the result for the mock: `when(categories.findByIdAndOwnerId(9L, 1L)).thenReturn(Optional.empty());`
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
You would wait for the app to start, and it needs a database. When something fails, you still have to find out whether the cause is JSON, login, SQL or the rule. When a unit test is red, you only have to look in the class being tested.
::::

::::deep[What happens if you remove `when(expenses.save(any()))...` from the first test?]
`save` returns `null`, `ExpenseResponse.from` throws a `NullPointerException`, and the test is red. The code is fine. The test did not define what the mock should return.
::::

::::deep[Every unit test is green. Does that mean the app works?]
No. A mock does not know whether the SQL is right, whether the JSON can be read, or which users may call the API. The next two lessons show how to test those parts.
::::

## When an interviewer asks

:::interview[How do you test a rule that depends on today's date?]{level=junior}
**I do not call `LocalDate.now()` directly. The service receives a `Clock` through its constructor, and the test passes in `Clock.fixed`.**

That lets the test hit the exact border between "today" and "tomorrow", time zone included, and give the same result on any day. I also make the test fail once to be sure it can catch the mistake.
:::
