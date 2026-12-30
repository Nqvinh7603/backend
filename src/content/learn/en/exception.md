---
title: Exceptions
goal: Report errors clearly, and keep the program running when something goes wrong.
minutes: 18
---

The expense tracker asks "How much?" and the user types `30k`. `Integer.parseInt` cannot turn the `k` into a number, so the whole program stops, and the twelve expenses already entered are gone. The program should tell the user what was wrong and ask again.

## Throw an exception with throw, catch it with try catch

**A method that gets bad data should `throw` an exception, and the caller uses `catch` to decide what to do next.**

```java run
int readAmount(String text) {
    int amount = Integer.parseInt(text);
    if (amount <= 0) {
        throw new IllegalArgumentException("The amount must be above 0, got " + amount);
    }
    return amount;
}

void main() {
    String[] inputs = {"45000", "30k", "-5"};
    for (String input : inputs) {
        try {
            IO.println("Saved " + readAmount(input));
        } catch (NumberFormatException e) {
            IO.println("Not a number: " + input);
        } catch (IllegalArgumentException e) {
            IO.println(e.getMessage());
        }
    }
    IO.println("Still running at the end");
}
```

```output
Saved 45000
Not a number: 30k
The amount must be above 0, got -5
Still running at the end
```

1. A method that cannot do its job throws an exception, an object that describes the error. It stops at that line and returns nothing. `parseInt` throws by itself when it sees `30k`; for a negative number, `readAmount` throws.
2. Execution leaves the `try` block and jumps to the first `catch` with a matching type, going from top to bottom.
3. `e` is the object that was thrown, and `e.getMessage()` gives its description. Make it say what is wrong and what the value was.

`NumberFormatException` is a subclass of `IllegalArgumentException`, so it has to come first. Put it second and the compiler reports an error, because the block above already catches it.

## An empty catch block hides the error

**With an empty `catch` the program does not stop, but the result is wrong and nobody is told.**

```java run
void main() {
    String[] inputs = {"45000", "30k", "15000"};
    int total = 0;
    for (String input : inputs) {
        try {
            total = total + Integer.parseInt(input);
        } catch (NumberFormatException e) {
        }
    }
    IO.println("Total: " + total);
}
```

```output
Total: 60000
```

The correct total is 90,000; the `30k` was dropped. At the very least, tell the user inside the `catch`. If this method does not know how to handle the error, do not catch it, and the exception will be passed up to its caller.

## Validate data in a record's compact constructor

**Check when the object is created, and nobody can create a negative expense.**

```java run
record Expense(String note, int amount) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("The amount must be above 0, got " + amount);
        }
    }
}

void main() {
    try {
        new Expense("Coffee", -5);
    } catch (IllegalArgumentException e) {
        IO.println(e.getMessage());
    }
}
```

```output
The amount must be above 0, got -5
```

The part `Expense { … }` without parentheses is a compact constructor, which only records have. It runs before the fields are set. If it throws, the caller never receives an object.

## An exception travels up through the callers on the stack

**An exception that is not caught is passed up from caller to caller until something catches it.**

Each running method has a compartment of memory (a stack frame), piled up on the stack. Step through and watch the stack when `parseInt` fails:

```java trace
int parse(String text) {
    int amount = Integer.parseInt(text);
    return amount;
}

void add(String text) {
    int amount = parse(text);
    IO.println("Saved " + amount);
}

void main() {
    try {
        add("30k");
        IO.println("Done");
    } catch (NumberFormatException e) {
        IO.println("Caught: " + e.getMessage());
    } finally {
        IO.println("Enter another expense");
    }
}
```

```output
Caught: For input string: "30k"
Enter another expense
```

| Method | Has a `catch` | What happens |
| --- | --- | --- |
| `parseInt` | No | It ends and its frame is dropped |
| `parse`, `add` | No | They end, and their remaining lines never run |
| `main` | Yes | The `catch` block runs and execution continues from there; the `Done` line is skipped |

The `finally` block runs whether or not there was an error, which suits cleaning up, such as closing a file.

If `main` did not catch it either, the program would stop and print a stack trace, the list of methods that were calling each other when the exception was created.

## Checked and unchecked exceptions

**For a checked exception, the compiler makes the caller `catch` it or write `throws`. For an unchecked one it does not.**

You make your own exception type with inheritance:

```java fails
class OverBudgetException extends Exception {
    OverBudgetException(String message) {
        super(message);
    }
}

void check(int total) throws OverBudgetException {
    if (total > 3000000) {
        throw new OverBudgetException("Over budget: " + total);
    }
}

void main() {
    check(3500000);
}
```

```output
error: unreported exception Main.OverBudgetException; must be caught or declared to be thrown
```

| Kind | Extends | The caller |
| --- | --- | --- |
| Checked | `Exception` | Must `catch` it, or write `throws` at the top of its own method to pass it on to the next caller |
| Unchecked | `RuntimeException`, such as `NumberFormatException` and `NullPointerException` | Is not forced to handle it |

Both kinds are thrown only while the program runs.

## Your turn

Read a list of amounts, some of them mistyped. Throw an exception for an invalid amount, catch it in the caller, and still add up the other lines correctly.

## Check yourself

::::deep[Why not let `readAmount` return `-1` for bad input?]
The caller may forget to check and add `-1` to the total. An exception cannot be missed that way: if nobody catches it, the program stops and the stack trace names the line that failed.
::::

::::deep[A `try` has 5 lines. Line 2 throws and the exception is caught. Do lines 3 to 5 run?]
No. Execution leaves the `try` block at line 2, runs the `catch`, and carries on below it. It does not return to line 3.
::::

::::deep[What if `catch (IllegalArgumentException e)` comes before `catch (NumberFormatException e)`?]
The compiler reports an error. The first block already accepts `NumberFormatException`, because it is a subclass, so the second block could never run.
::::

## When an interviewer asks

:::interview[What is the difference between checked and unchecked exceptions?]{level=junior}
**For a checked exception the compiler makes you catch it or declare `throws`. For an unchecked one it does not.**

Unchecked means `RuntimeException`, `Error` (serious trouble such as running out of memory) and their subclasses. A `RuntimeException` is usually a mistake in the code, such as using a `null` variable. Checked is usually trouble from outside that correct code can still meet, such as a file that cannot be read (`IOException`). Both are thrown at run time.
:::
