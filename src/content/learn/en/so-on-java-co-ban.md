---
title: "Review sheet: Java basics"
goal: Go over the whole stage in ten minutes and find what is still missing.
minutes: 10
kind: sheet
---

Cover the right-hand column of the table with your hand, look at the name on the left and explain it aloud. If you cannot explain one, open that lesson again. There is no need to reread the others.

## Summary table of basic Java concepts

| Concept | Remember |
| --- | --- |
| [A program](https://steelreed.com/en/learn/chuong-trinh-dau-tien/) | The compiler checks the whole file and turns it into bytecode; the JVM runs the bytecode. |
| [Variable](https://steelreed.com/en/learn/bien-va-kieu-du-lieu/) | A named place in memory that holds one value. `=` works out the right side first, then stores it on the left. |
| [Types](https://steelreed.com/en/learn/bien-va-kieu-du-lieu/) | `int` and `long` for whole numbers, `double` for decimals (stored approximately), `boolean` for true or false, `String` for text. |
| [Input](https://steelreed.com/en/learn/nhap-va-tinh/) | Always text. Convert it with `Integer.parseInt` before you calculate. |
| [if](https://steelreed.com/en/learn/re-nhanh-if/) | Conditions are checked from the top, stopping at the first true one. |
| [switch](https://steelreed.com/en/learn/chon-voi-switch/) | Compares one value with a few fixed ones and gives back a result. |
| [for](https://steelreed.com/en/learn/vong-lap-for/) | Repeats when you know how many times. The counter cannot be used after the loop ends. |
| [while](https://steelreed.com/en/learn/vong-lap-while/) | Repeats as long as a condition is true, and checks only before each round. |
| [Method](https://steelreed.com/en/learn/ham/) | A named piece of code: takes parameters, hands back a result with `return`. |
| [Array](https://steelreed.com/en/learn/mang/) | A row of boxes of one type, fixed in number, starting at box 0. |
| [String](https://steelreed.com/en/learn/chuoi/) | Cannot be changed. Methods such as `strip` give back a new string. |

## Example combining a method, switch, array, for and if

A cafe sells cups in sizes S, M and L. The base price is 30,000 and larger sizes cost extra. The code works out the price of each cup and the total, using a method, a `switch`, an array, a `for` and an `if`. Guess what it prints before you look down.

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

## Six common Java mistakes beginners make

| You write | What happens | Write instead |
| --- | --- | --- |
| `7 / 2` | Gives `3`; the decimal part is dropped | `7.0 / 2` |
| `"Total: " + 2 + 3` | Gives `Total: 23` | `"Total: " + (2 + 3)` |
| `name == "Lan"` | Asks whether both are the same object, which is unreliable | `name.equals("Lan")` |
| `i <= a.length` | Reads past the last box of the array and fails while running | `i < a.length` |
| `text.strip();` | The result is dropped, `text` is unchanged | `text = text.strip();` |
| An `int` calculation that goes above 2.1 billion | Overflow: a wrong result, often negative, with no error | Calculate with `long` |

## Review questions on Java basics

Answer out loud first, then open the answer and compare.

::::deep[Why does one missing semicolon stop the whole program, even the lines above it?]
The compiler checks the entire file before anything runs. With one error left there is no bytecode, so the JVM has nothing to run.
::::

::::deep[A method changes its `int` parameter. Does the caller's variable change?]
No. The value was copied into the method's own place in memory. The method changes the copy, and that memory is discarded when the method ends.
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
The calculation is in one place, so you change it only once. The name tells the reader what the code does, and you can try the method on its own.
::::

## Test before moving on to stage 2

Open an empty file and write the guessing game again without looking at the old lessons. If you forget the name of a command, look it up; people do that every day at work. Once it runs correctly, go on to stage 2. If you sit in front of the empty file and do not know where to begin, redo a few exercises from this stage and try again.
