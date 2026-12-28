---
title: Making choices with if
goal: Let your program do one thing or another, depending on the data.
minutes: 15
---

So far, every program you wrote has run all of its lines, top to bottom. Add the line "You spent too much today" to the expense tracker and it shows up every day, even when all you bought was an iced tea. An `if` statement lets the program skip that line when you are within the limit.

## Write a condition with if and else

The daily spending limit is 200,000 đồng, and today the user types `250000`:

```java run stdin="250000"
void main() {
    int spent = Integer.parseInt(IO.readln());
    int limit = 200_000;

    if (spent > limit) {
        IO.println("Over the limit by " + (spent - limit) + " đồng");
    } else {
        IO.println("Within the limit");
    }
    IO.println("Saved");
}
```

```output
Over the limit by 50000 đồng
Saved
```

The parentheses after `if` hold the condition, an expression whose result is either true or false. Working out `spent > limit` is like working out `2 + 3`, except that the result is a `boolean`. On `true`, the code in the first pair of `{ }` runs. On `false`, the computer jumps over it and runs the part after `else`, which means "otherwise". If there is nothing to do in that case, leave `else` out.

"Saved" sits outside both pairs of braces, so it appears every day.

For "less than" write `<`, for "greater than or equal" `>=`, for "less than or equal" `<=`, and for "different" `!=`. Asking whether two numbers are equal takes two signs, `==`, because a single one already means assign. Leave one out and the compiler reports an error:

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

`age = 18` stores 18 in `age`, so what reaches the `if` is the number 18 and no longer a true or false. In this lesson you use these signs with numbers. Two `String`s are compared in another way, which the lesson on strings covers.

## Avoid a semicolon right after if

The compiler caught that mistake. It says nothing about this one:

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

50,000 is below the limit, yet the program prints "Over the limit". The cause is the `;` after the parentheses. It ends the `if` right there, which now means "if over the limit, do nothing". The code in braces no longer belongs to the `if`, so it always runs. Get used to typing `{` straight after `)` so that you do not put a `;` in between.

## Handle several cases with else if

A car park charges 5,000 for up to 2 hours, 10,000 for up to 6, and 20,000 beyond that. For a third case, add `else if`. This customer stays 5 hours; step through and see which lines the computer runs:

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

The conditions are checked from the top, and the computer stops at the first true one. The second only has to be `hours <= 6`, because it is checked only when the first was false, which means more than 2 hours.

`int fee;` creates the variable without giving it a value yet. It has to be created outside, since a variable created inside a pair of `{ }` can only be used inside that pair.

Because the computer stops at the first true condition, the wrong order gives the wrong result. A score of 9 should be "Excellent":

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

9 is more than 5, so the computer stops at the first condition and never checks `score >= 8`. Put the condition that is harder to meet first, here `score >= 8`.

## Combine conditions with `&&`, `||` and `!`

A cafe hires people aged 18 to 60. In maths you would write 18 ≤ age ≤ 60. In Java you write two comparisons and connect them: `age >= 18 && age <= 60`. Read `&&` as "and": the whole thing is true only when both sides are.

`||` is "or", and one true side is enough: `age < 6 || age >= 60`. `!` turns true into false and false into true, so `!paidInCash` is true when `paidInCash` is `false`. Arithmetic is done first, then comparisons, then `&&`, and `||` last. If you mix `&&` and `||` in one condition, add parentheses so that the order is clear to the reader.

When the left side of `&&` is false, the computer does not work out the right side. So `people != 0 && total / people > 100_000` never divides by 0, the error that stopped the program in the previous lesson.

## Your turn

Work out a bus fare from the passenger's age. There are three prices, and the ages right on the boundaries need care.

## Check yourself

::::deep[In the parking example, turn `else if` into a separate `if` and park for 1 hour. What is the fee?]
10000. The first `if` sets 5000. The second `if` is now a separate statement, so it is still checked; `1 <= 6` is true as well, and `fee` is overwritten.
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
