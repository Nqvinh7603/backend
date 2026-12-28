---
title: Unit tests
goal: Let the machine re-check the rules of your app every time you change the code.
minutes: 35
---

Your `requests.http` holds 22 requests. Today you change one line in `ExpenseService`, and to be sure nothing broke you send every one of them and read every answer. The first time you do all 22. By the tenth time you send the three or four you are used to, and the bug is in one you skipped.

Comparing a result with what you expected is work a machine can do, and it never gets bored.

## Let the code compare for you

Take one small rule: an expense may not be dated tomorrow.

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

There is nothing clever in `check`. If the result is what you expected, it moves on; if not, it throws and says what was different. A method that tries out a small part of the app and compares the result like this is called a unit test.

The "small part" is usually one class running alone, with no server and no database. That is why dozens of tests finish in a few seconds, and why you will actually run them after each change.

## A first test for ExpenseService

In the project you do not have to write `check` yourself. `spring-boot-starter-webmvc-test` in your `pom.xml` has been bringing in three libraries since day one: JUnit finds the tests and runs them, AssertJ compares results with `assertThat`, and Mockito makes stand-ins.

You need stand-ins because `ExpenseService` asks for three repositories, and a real repository needs a database. Mockito creates an object with all the methods of a repository and nothing inside. That object is called a mock.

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

What is new in there:

- `import static` lets you call a `static` method without the class name in front.
- `@Test` (`org.junit.jupiter.api`) is the label that tells JUnit which methods are tests.
- `mock(...)` makes a stand-in. Until you tell it otherwise, its methods return `null`, `0` or an empty list, depending on the type.
- `when(...).thenAnswer(...)` is an instruction: whoever calls `save` with anything gets that same thing back.
- `isThrownBy` demands that the code in the lambda throws exactly this kind of exception.
- `verifyNoInteractions(expenses)` demands that nobody has called the repository, so nothing was saved.

Click the green triangle next to the class name. Both tests are green.

## Make it fail once

A test that is green from the start has not yet shown that it guards anything. Open `ExpenseService`, turn the line `rejectFutureDate(request.spentOn());` in `create` into a comment, and run again. `rejectsAnExpenseOfTomorrow` goes red:

```text
Expecting actual throwable to be an instance of:
  com.example.expenses.common.InvalidFieldException
but was:
  java.lang.NullPointerException: Cannot invoke "com.example.expenses.expense.Expense.getCategory()" because "expense" is null
```

With the rule gone, the code went on to `save`, the mock had no instructions and returned `null`, and the code tripped over that `null`. So the test is red because the rule is missing, which is what it is there to notice. Put the line back, run again, green.

Some tests can never go red. `assertThat(created.amount());` has lost the comparison that should follow, so it checks nothing. When you later let an AI write tests, try the same trick: break one line of code and see whether anything complains.

## How JUnit calls those methods

JUnit is only a program that calls your methods. One that finishes without throwing has passed. In miniature it looks like this, where `Runnable` is an interface that ships with Java and has one method, `run()`, and `Throwable` is the parent of every kind of error:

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

The middle one is red and the one after it still runs. The real JUnit also creates a new `ExpenseServiceTest` object for every `@Test` method, so each test gets fresh mocks, untouched by the instructions of the one before.

## A clock that stands still

The service receives one more thing from outside: the clock. In the test, `Clock` stands still at 1:30 in the morning of 21 December 2026, so "tomorrow" is always the 22nd. If the service called `LocalDate.now()` instead of `LocalDate.now(clock)`, then from 22 December 2026 on `rejectsAnExpenseOfTomorrow` would be red although nobody touched the code. A test has to give the same result whatever day you run it.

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
