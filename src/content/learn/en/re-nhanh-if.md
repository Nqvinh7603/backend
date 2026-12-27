---
title: Making choices with if
goal: Let your program do one thing or another, depending on the data.
minutes: 15
---

The expense tracker should warn you when you spend too much in one day. So far, every program you wrote has run all of its lines. A warning should appear only when it is needed, so the computer has to be able to skip a piece of code.

## In plain words

An **`if` statement** asks a question whose answer is true or false. If it is true, one piece of code runs. If not, that code is skipped or another piece runs instead.

You do this every morning: if it is raining, take a raincoat. The question "is it raining?" is called the **condition**.

## Try it

The user types `250000`.

```java run stdin="250000"
void main() {
    int spent = Integer.parseInt(IO.readln());
    int limit = 200_000;

    if (spent > limit) {
        IO.println("Over the limit by " + (spent - limit) + " dong");
    } else {
        IO.println("Within the limit");
    }
    IO.println("Saved");
}
```

```output
Over the limit by 50000 dong
Saved
```

- The condition goes in parentheses after `if`. When it is true, the code in the first pair of `{ }` runs.
- `else` means "otherwise". Its code runs only when the condition is false. If you have nothing to do in that case, leave `else` out.
- The last line is outside both pairs of `{ }`, so it always runs.

| You write | It asks |
| --- | --- |
| `a > b`, `a < b` | Greater than? Less than? |
| `a >= b`, `a <= b` | Greater than or equal? Less than or equal? |
| `a == b`, `a != b` | Equal? Different? |

This table is for numbers. Comparing two `String`s works differently; the lesson about strings covers it.

Three symbols let you combine questions:

- `&&` means **and**: `age >= 18 && age <= 60` is true when both sides are true. Java does not accept the short form `18 <= age <= 60`.
- `||` means **or**: `age < 6 || age >= 60` is true when at least one side is true.
- `!` means **not**: `!paidInCash` is true when `paidInCash` is `false`.

Arithmetic is done first, then comparisons, then `&&` and `||`. When you use both `&&` and `||`, add parentheses to make your meaning clear.

## Inside the machine

A condition is a calculation too, and its result is a `boolean`. On `false` the computer **jumps** over the code in the braces and carries on after the `}`.

For more than two cases, add `else if`. Here is a parking fee based on hours; the user types `5`. Step through and see which lines the computer visits.

```java trace stdin="5"
void main() {
    int hours = Integer.parseInt(IO.readln());
    int fee;
    if (hours <= 2) {
        fee = 5_000;
    } else if (hours <= 6) {
        fee = 10_000;
    } else {
        fee = 20_000;
    }
    IO.println("Fee: " + fee);
}
```

```output
Fee: 10000
```

- The questions are asked from top to bottom, and the computer stops at the **first true one**. The questions below it are never asked.
- That is why the second question only needs `hours <= 6`. Once you get that far, `hours` must be more than 2.
- `int fee;` only names the variable and gives it no value yet, so there is no stop on that line. It has to be created outside, because a variable created inside a pair of `{ }` is gone once you leave it.

`&&` stops early as well: when the left side is false, the right side is not worked out at all. So `people != 0 && total / people > 100_000` never divides by 0.

## Common mistakes

**Writing `=` when you want to compare.** One `=` assigns; two, `==`, ask "are these equal?":

```java fails
void main() {
    int age = 17;
    if (age = 18) {
        IO.println("Just old enough");
    }
}
```

```output
error: incompatible types: int cannot be converted to boolean
```

`if` needs a `boolean`, and this assignment produces the number 18. Change it to `age == 18`.

**Putting the wider condition first.** A score of 9 should be "Excellent":

```java run
void main() {
    int score = 9;
    if (score >= 5) {
        IO.println("Pass");
    } else if (score >= 8) {
        IO.println("Excellent");
    }
}
```

```output
Pass
```

9 is also greater than 5, so the computer stops at the first question. Ask `score >= 8` first.

**A stray `;` after the condition.**

```java run
void main() {
    int spent = 50_000;
    if (spent > 200_000); {
        IO.println("Over the limit");
    }
}
```

```output
Over the limit
```

The `;` ends the `if` statement right there, so the code in `{ }` always runs. There is no error message. Write the `{` straight after the `)`.

## Your turn

Work out a bus fare from the passenger's age. There are three prices, and the ages right on the boundaries need care.

## Check yourself

::::deep[In the parking example, turn `else if` into a separate `if` and park for 1 hour. What is the fee?]
10000. The first `if` sets 5000. The second `if` is now a question of its own, so it is still asked; `1 <= 6` is true as well, and `fee` is overwritten.
::::

::::deep[Why should you test with the exact boundary numbers, such as 2 and 6?]
Because `<` and `<=` differ only at that number. If you test with 1, 4 and 9, everything looks right even when you typed the wrong one.
::::

::::deep[Children under 6 and people aged 60 or over travel free. What happens with `&&` instead of `||`?]
Nobody travels free. `&&` needs both sides to be true, and nobody is under 6 and at least 60 at the same time.
::::

## When an interviewer asks

:::interview[Why does the order of the two sides of && matter?]{level=junior}
**Because `&&` works out the left side first, and if that is false it never touches the right side.**

`people != 0 && total / people > 100_000` is safe; swap the sides and the program stops with a division by zero when `people` is 0. `||` works the same way: if the left side is true, the right side is skipped.
:::
