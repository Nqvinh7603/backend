---
title: Choosing one of many with switch
goal: Pick a result based on one value in a few clear lines, and let the compiler tell you when a case is missing.
minutes: 12
---

The expense tracker stores categories as numbers: 1 is food, 2 is transport, 3 is electricity, 4 is water. You could print the category name using `if`, but you would repeat `code ==` in every branch. With ten categories that gets tiring to read.

## In plain words

A **`switch`** looks at one value and picks the one branch that matches it.

It is like the floor guide in a lift: floor 1 reception, floor 2 clinic, floor 3 offices. You have a number, you look it up, you get the name.

## Try it

The user types `4`.

```java run stdin="4"
void main() {
    int code = Integer.parseInt(IO.readln());
    String category = switch (code) {
        case 1 -> "Food";
        case 2 -> "Transport";
        case 3, 4 -> "Bills";
        default -> "Other";
    };
    IO.println("Category: " + category);
}
```

```output
Category: Bills
```

| Part | Meaning |
| --- | --- |
| `switch (code)` | The value to look up |
| `case 1 -> "Food";` | If it is 1, the result is `"Food"` |
| `case 3, 4 -> …` | Several values with the same result, separated by commas |
| `default -> …` | Every other value |
| `};` | The end of the `switch`, then the `;` that ends the assignment `String category = …` |

The whole `switch { … }` produces **one value**, just as `2 + 3` produces 5. That is why you can store it in a variable. Used this way it is called a **switch expression**.

A `switch` also works on a `String`, for example `case "M" -> 5_000;`. It compares the text itself, and capital and small letters count as different.

If you want an action rather than a result, write `case 1 -> IO.println("Food");` and leave out the assignment.

## Inside the machine

Step through and see where the computer goes. Vehicle codes: 1 is a bicycle, 2 a motorbike, 3 a car. The user types `3`.

```java trace stdin="3"
void main() {
    int vehicle = Integer.parseInt(IO.readln());
    int fee = switch (vehicle) {
        case 1 -> 2_000;
        case 2 -> 5_000;
        case 3 -> 25_000;
        default -> 0;
    };
    IO.println("Fee: " + fee);
}
```

```output
Fee: 25000
```

- The computer jumps straight to branch 3 without stopping at branches 1 and 2. While compiling, Java prepared a table that says which value leads to which branch. At run time the JVM only has to look it up.
- After one branch has run, the computer leaves the `switch`. No other branch runs.
- With a handful of branches, `switch` and `if` are about equally fast. Choose `switch` because it is easier to read and harder to leave incomplete.

Why harder to leave incomplete? `fee` must get a value in every case. If some number is not handled by any branch, the compiler refuses straight away instead of waiting until the program runs.

## Common mistakes

**No `default`.** What about category 5?

```java fails
void main() {
    int code = 5;
    String category = switch (code) {
        case 1 -> "Food";
        case 2 -> "Transport";
    };
    IO.println(category);
}
```

```output
error: the switch expression does not cover all possible input values
```

An `int` has more than 4 billion possible values. You cannot list them all, so you need a `default`.

**Forgetting the `;` after the last `}`.**

```java fails
void main() {
    int code = 2;
    String category = switch (code) {
        case 1 -> "Food";
        default -> "Other";
    }
    IO.println(category);
}
```

```output
Main.java:6: error: ';' expected
```

This is one assignment spread over several lines, and every assignment ends with a `;`.

**Using `switch` for a range.** "Aged 6 to 15" is a range, not a few separate values. An `if` with `>=` and `<=` is much shorter there.

In older code you will see `case 1:` with a colon. In that style each branch has to end itself with a `break`; forget it and the computer runs on into the next branch. The arrow form does not have this problem.

## Your turn

The user enters a month and you print how many days it has. Many months share the same number, so you do not need 12 branches.

## Check yourself

::::deep[Why does the `switch` above need a `default`, while an `if` can do without `else`?]
That `switch` has to produce a value to store, so every case needs a result. An `if` statement only decides whether some code runs, and running nothing is fine.
::::

::::deep[What happens if you write `case 2` in two different branches?]
The compiler reports `duplicate case label`. If one value led to two branches, there would be no way to choose.
::::

::::deep[Orders of 500,000 dong or more get 10% off. Would you use `if` or `switch`?]
`if`, because it is a range: 500,000, 500,001 and everything above. `switch` fits when you can list each value.
::::

## When an interviewer asks

:::interview[When do you use switch instead of if?]{level=junior}
**Use `switch` to compare one variable with several fixed values, and `if` when the condition is a range or involves several variables.**

Since Java 14, a `switch` written with arrows can produce a value and stops after one branch. When it produces a value, the compiler reports any case left without a result. If you miss a case in a chain of `if`s, the program usually still runs and gives the wrong answer.
:::
