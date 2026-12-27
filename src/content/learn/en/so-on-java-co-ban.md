---
title: "Review sheet: Java basics"
goal: Go over the whole stage in ten minutes and find what is still missing.
minutes: 10
kind: sheet
---

Cover the right-hand column of the table and say it in your own words. When you get stuck, open that one lesson. You do not have to repeat the stage.

## One sentence each

| Thing | Remember |
| --- | --- |
| [A program](https://steelreed.com/en/learn/chuong-trinh-dau-tien/) | The compiler checks the whole file and turns it into bytecode; the JVM runs the bytecode. |
| [Variable](https://steelreed.com/en/learn/bien-va-kieu-du-lieu/) | A named place in memory. `=` works out the right side first, then stores it on the left. |
| [Types](https://steelreed.com/en/learn/bien-va-kieu-du-lieu/) | `int` and `long` for whole numbers, `double` for approximate decimals, `boolean` for true or false, `String` for text. |
| [Input](https://steelreed.com/en/learn/nhap-va-tinh/) | Always text. Convert it with `Integer.parseInt` before you calculate. |
| [if](https://steelreed.com/en/learn/re-nhanh-if/) | Checked from the top; the first true condition wins. |
| [switch](https://steelreed.com/en/learn/chon-voi-switch/) | Compares one value with a few fixed ones and gives back a result. |
| [for](https://steelreed.com/en/learn/vong-lap-for/) | Repeats when you know how many times. |
| [while](https://steelreed.com/en/learn/vong-lap-while/) | Repeats as long as a condition is true. |
| [Method](https://steelreed.com/en/learn/ham/) | A named piece of code: takes parameters, hands back a result with `return`. |
| [Array](https://steelreed.com/en/learn/mang/) | A row of boxes of one type, fixed in number, starting at box 0. |
| [String](https://steelreed.com/en/learn/chuoi/) | Cannot be changed. Methods such as `strip` give back a new string. |

## Read the code, remember the rest

This program uses nearly everything from the stage. Guess the output before you look.

```java run
int feeFor(String size) {
    return switch (size) {
        case "S" -> 0;
        case "M" -> 5_000;
        default -> 10_000;
    };
}

void main() {
    String[] sizes = {"S", "M", "L"};
    int total = 0;
    for (int i = 0; i < sizes.length; i++) {
        int price = 30_000 + feeFor(sizes[i]);
        if (price >= 40_000) {
            IO.println("Large cup: " + price);
        }
        total = total + price;
    }
    IO.println("Total: " + total);
}
```

```output
Large cup: 40000
Total: 105000
```

## Easy to mix up

| You write | What happens | Write instead |
| --- | --- | --- |
| `7 / 2` | Gives `3`; the decimal part is dropped | `7.0 / 2` |
| `"Total: " + 2 + 3` | Gives `Total: 23` | `"Total: " + (2 + 3)` |
| `name == "Lan"` | Asks whether both are the same object, which is unreliable | `name.equals("Lan")` |
| `i <= a.length` | Goes past the last box and fails while running | `i < a.length` |
| `text.strip();` | The result is dropped, `text` is unchanged | `text = text.strip();` |
| `int` above 2.1 billion | Overflows into a negative number, silently | `long` |

## Ask yourself

Say your answer out loud, then open it.

::::deep[Why does one missing semicolon stop the whole program, even the lines above it?]
The compiler checks the entire file before anything runs. With one error left there is no bytecode, so the JVM has nothing to run.
::::

::::deep[A method changes its `int` parameter. Does the caller's variable change?]
No. The value was copied into the method's own compartment. The method changes the copy, and that compartment is discarded when it ends.
::::

::::deep[When do you pick `while` over `for`?]
When you do not know the number of rounds, only the condition for another one. Asking again until the user types a valid number is an example.
::::

::::deep[What is the difference between a compile error and a runtime error?]
A compile error breaks the rules of Java, and no line has run. A runtime error is valid code meeting data it cannot handle, such as turning `abc` into a number.
::::

::::deep[Where do you look first in a long error message?]
At the name and message of the error on the first line, then at the first line that mentions your own file. The number after the file name is the line to open.
::::

::::deep[Why move code into a method when it works fine inside `main`?]
The rule lives in one place, so you change it once. The name explains what it does, and you can try the method on its own.
::::

## When to move on

You can write the guessing game again without opening the old lessons, except to look up the name of a command. Forgetting names is normal. Not knowing where to start is the sign to redo the exercises of this stage.
