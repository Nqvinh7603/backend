---
title: Exceptions
goal: Report errors clearly, and keep the program running when something goes wrong.
minutes: 18
---

The expense tracker asks for an amount and the user types `30k`. `Integer.parseInt` cannot turn that into a number. The whole program stops, and every expense entered so far is gone.

## In plain words

An **exception** is an object that describes something unusual that just happened. A method that cannot do its job **throws** an exception: it stops right there and returns no result. The code that called it can **catch** the exception and deal with it.

Say you send your brother out for pho and the place is closed. He does not invent a bowl of pho. He calls you, and you decide what to eat instead.

## Try it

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

- `throw new …("…")` creates an exception and throws it. The message should say what is wrong and what the value was.
- `try { }` wraps code that may throw.
- `catch (SomeType e)` runs only when the exception is of that type. `e` is the very object that was thrown, and `e.getMessage()` returns its description.

Java tries each `catch` from top to bottom and uses the first one that fits. `NumberFormatException` is a subclass of `IllegalArgumentException`, so it has to come first.

The best place to stop bad data is where the object is created. A record has a **compact constructor** for this: the record's name and `{ }`, without parentheses. It runs before the fields are set, so if it throws, the caller never gets an object.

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

## Inside the machine

When one method calls another, their compartments pile up on the stack. Step through the lines and watch that pile when `parseInt` throws.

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

This is how a handler is found:

1. Does the running method have a matching `catch`? `parseInt` does not, and neither does `parse`, so their compartments are dropped. The `return` line of `parse` never runs.
2. Go back to the method that called `parse`. `add` has none either, so its compartment is dropped too.
3. `main` has one. Execution jumps into the `catch` and continues from there. The `Done` line is skipped.

If `main` did not catch it either, the program would stop and print a **stack trace**: the list of methods that were calling each other, recorded when the exception was created.

A `finally` block runs whether or not there was an exception. It is for cleaning up that must always happen.

### Two kinds of exception

You make your own type with inheritance. `extends Exception` gives a **checked exception**: the compiler forces the caller to catch it, or to write `throws` to say it lets the exception pass further up.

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

Write `extends RuntimeException` instead and it becomes an **unchecked exception**: the compiler stops reminding you. `NumberFormatException` and `NullPointerException` are of this kind. Both kinds happen only while the program runs. The difference is whether the compiler makes you think about them.

## Common mistakes

**An empty `catch`.** The error disappears and a wrong number stays:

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

The 30 thousand expense was dropped and nobody was told. At the very least, tell the user inside the `catch`. If you do not know how to handle it yet, do not catch it; let it travel up.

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
