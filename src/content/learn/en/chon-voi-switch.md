---
title: Choosing one of many with switch
goal: Pick a result based on one value in a few clear lines, and let the compiler tell you when a case is missing.
minutes: 12
---

The expense tracker does not store the word "Food". It stores a short code: 1 is food, 2 is transport, 3 is electricity, 4 is water. When the month is printed for a person to read, each code has to become a name again. An `if` can do that.

## Writing code == four times

The user types the code `4`:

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

It works. But every question is about `code`, every branch assigns to `category`, and your eyes have to get past all that repetition to find the part worth reading: which code gives which name.

A `switch` keeps just that part:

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

The value to look up goes in the parentheses. Each `case` is one line of a lookup table: 1 gives `"Food"`. Codes that share a name go together, `case 3, 4`. `default` catches every other code.

Everything from the word `switch` to the closing `}` produces one value, the way `2 + 3` produces 5, so you can store it straight in a variable. Used like this it is called a switch expression. A `switch` can also look up a `String`, for example `case "M" -> 5_000;`, and capital and small letters count as different.

## Two complaints from the compiler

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

The message says this `switch` does not cover every value it might get. `category` needs a name in every case, and nobody has dealt with code 5. An `int` has more than 4 billion possible values, far too many to list, so you need a `default`.

This is where `switch` clearly beats a chain of `if`s. Forget a case in an `if` and the program usually still runs and prints something wrong. Forget it here and the program never starts.

The second complaint tends to be about a semicolon:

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

The block covers many lines, but it is a single assignment that began at `String category =`. Every assignment ends with a `;`, so one more is due after the last `}`.

## Straight to the right branch

A car park uses 1 for bicycles, 2 for motorbikes and 3 for cars. The vehicle coming in has code 3:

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

Step through it and you will see the computer go straight to branch 3 without stopping at 1 or 2. While compiling, Java prepared a table of which value leads to which branch, and the JVM only has to look it up. After one branch, it leaves the `switch`.

That sounds faster than `if`, but with a handful of branches you could not measure the difference. The reasons to pick `switch` are still that it reads better and is harder to leave incomplete.

## Where switch does not help

"Aged 6 to 15" is a range. With `switch` you would list ten numbers, and for prices the list would never end. For ranges, go back to `if` with `>=` and `<=`.

If you want something done and need no result, write `case 1 -> IO.println("Food");` and drop the assignment at the front.

In older code you will see `case 1:` with a colon. That style makes every branch end itself with `break`. Leave one `break` out and the computer runs on into the branch below. In new code, use the arrow.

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
