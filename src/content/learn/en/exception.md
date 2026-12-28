---
title: Exceptions
goal: Report errors clearly, and keep the program running when something goes wrong.
minutes: 18
---

The expense tracker asks "How much?" and the user types `30k`. `Integer.parseInt` has no idea what to do with a `k`, gives up, and takes the whole program down with it. The twelve expenses entered before that are gone.

People mistype things every day. The program should tell them what was wrong and ask again.

## Call home when the shop is closed

You send your brother out for pho and the place is closed. He does not bring back a pretend bowl of pho. He calls, and you decide what to eat instead. A method in Java can do the same:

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

A method that cannot do its job throws an exception, an object that describes what went wrong. It stops at that very line and returns nothing. `parseInt` throws by itself when it sees `30k`; for a negative number, `readAmount` checks and does the `throw`. Make the message say what is wrong and what the value was, because the person reading it while hunting for a bug will usually be you.

The caller puts the code that may fail inside `try { }`. When there is an exception, execution jumps to the first `catch` with a matching type, going from top to bottom. `e` is the object that was thrown, and `e.getMessage()` gives its description. `NumberFormatException` is a subclass of `IllegalArgumentException`, so it has to come first, or it would never get its turn.

## Do not swallow the error

There is a very quick way to stop the program from crashing, which is an empty `catch`:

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

45,000 plus 30,000 plus 15,000 should be 90,000. The `30k` was dropped and nobody was told, and a wrong number is much harder to notice than a program that stops. At the very least, tell the user inside the `catch`. If you do not know how to handle it yet, do not catch it, and let it travel up.

## Stop it when the expense is created

Instead of checking everywhere something is typed in, you can make a negative expense impossible:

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

## How far up an exception goes

Where is "up"? When one method calls another, their compartments pile up on the stack. Step through and watch that pile when `parseInt` fails:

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

`parseInt` has no `catch`, so its compartment is dropped. Back to `parse`: none there either, dropped as well, and its `return` line never runs. The same goes for `add`. `main` does have one, so execution enters that `catch` and continues from there, and the `Done` line is skipped. The `finally` block runs whether or not there was an error, which suits cleaning up.

If `main` did not catch it either, the program would stop and print a stack trace, which is the list of methods that were calling each other when the exception was created.

## Errors the compiler makes you think about

You make your own error type with inheritance. Extend `Exception` and you get a checked exception. Whoever calls a method that may throw it has to `catch` it, or write `throws` at the top of their own method to let it pass further up:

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

Write `extends RuntimeException` instead and it is an unchecked exception, about which the compiler says nothing. `NumberFormatException` and `NullPointerException` are of this kind. Both kinds are thrown only while the program runs. What differs is whether you are reminded at compile time.

## Your turn

Read a list of amounts, some of them mistyped. Throw an exception for an invalid amount, catch it in the caller, and still add up the other lines correctly.

## Check yourself

::::deep[Why not let `readAmount` return `-1` for bad input?]
The caller may forget to check and add `-1` to the total. An exception cannot slip by quietly: if nobody catches it, the program stops and names the line.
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
