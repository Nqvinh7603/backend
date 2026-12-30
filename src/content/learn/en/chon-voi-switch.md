---
title: Choosing one of many with switch
goal: Pick a result based on one value in a few clear lines, and let the compiler tell you when a case is missing.
minutes: 12
---

The expense tracker stores short codes: 1 is food, 2 is transport, 3 is electricity, 4 is water. When the month is printed, each code has to become a name again. An `if` can do that, but a `switch` is shorter.

## Replace an if else chain with a switch expression

**A `switch` puts each value next to its result, and the whole block produces one value you can store.**

With `if`, `code ==` and `category =` are repeated four times:

```java run stdin="4"
void main() {
    int code = Integer.parseInt(IO.readln());
    String category;
    if (code == 1) {
        category = "Food";
    } else if (code == 2) {
        category = "Transport";
    } else if (code == 3 || code == 4) {
        category = "Bills";
    } else {
        category = "Other";
    }
    IO.println("Category: " + category);
}
```

```output
Category: Bills
```

With `switch`, only the pairs of code and name are left:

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

- Each `case` is one branch: the value is left of the arrow, the result right of it.
- `case 3, 4` means several codes share a name.
- `default` is the branch for every other code.

A `switch` that produces a value is called a switch expression. It can also compare a `String`, for example `case "M" -> 5_000;`, and capital and small letters count as different.

## Fix a missing default and a missing semicolon

**A switch expression needs a result for every value, and ends with `;` like any assignment.**

Take the `default` line away:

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

Code 5 matches no branch. An `int` has more than 4 billion possible values, too many to list, so you need a `default`. Forget a case in a chain of `if`s and the program usually still runs and prints something wrong.

The second common error is a missing semicolon. The whole block is one assignment, so its closing `}` needs a `;`:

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

## Watch switch go straight to the matching branch

**This `switch` goes straight to the matching branch, runs it, and leaves the block.**

A car park uses 1 for bicycles, 2 for motorbikes and 3 for cars:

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

While compiling, Java prepared a table of which value leads to which branch. The JVM (the program that runs Java code) only looks it up, without comparing one by one.

With a handful of branches, the speed difference from `if` is too small to notice. Pick `switch` because it reads better and is harder to leave incomplete.

## Use if for ranges and read old-style switch

**Use `if` when the condition is a range. Use `switch` with arrows when you can list the values.**

| What you have | How to write it |
| --- | --- |
| A range such as "aged 6 to 15", or prices | `if` with `>=` and `<=` |
| Branches that do something but produce no value | `case 1 -> IO.println("Food");`, without the assignment |
| `case 1:` in older code | Every branch has to end itself with `break` |

In the old style, leave one `break` out and the computer runs the branch below too, even though the value does not match. In new code, use the arrow.

## Your turn

The user enters a month and you print how many days it has. Many months share the same number, so you do not need 12 branches.

## Check yourself

::::deep[Why does the `switch` that turns codes into names need a `default`, while an `if` can do without `else`?]
That `switch` has to produce a value to store, so every case needs a result. An `if` statement only decides whether some code runs, and running nothing is fine.
::::

::::deep[What happens if you write `case 2` in two different branches?]
The compiler reports `duplicate case label`. If one value led to two branches, there would be no way to choose.
::::

::::deep[Orders of 500,000 đồng or more get 10% off. Would you use `if` or `switch`?]
`if`, because it is a range: 500,000, 500,001 and everything above. `switch` fits when you can list each value.
::::

## When an interviewer asks

:::interview[When do you use switch instead of if?]{level=junior}
**Use `switch` to compare one variable with several fixed values, and `if` when the condition is a range or involves several variables.**

Since Java 14, a `switch` written with arrows can produce a value and stops after one branch. When it produces a value, the compiler reports any case left without a result. If you miss a case in a chain of `if`s, the program usually still runs and gives the wrong answer.
:::
