---
title: Methods
goal: Give a piece of code a name, pass data in and get a result out.
minutes: 15
---

In the program of Mr Tu's car park, the fee rule sits in three places: where the price is quoted, where the ticket is printed and where the takings are added up. When the price went up, somebody missed the third one. As a result, the price on the ticket is different from the price in the books.

## Write a method with parameters and a return value

**A method is a named piece of code. Write the fee rule once, and call it by name wherever you need it.**

```java run
int parkingFee(int hours) {
    if (hours <= 2) {
        return 5_000;
    }
    if (hours <= 6) {
        return 10_000;
    }
    return 20_000;
}

void printTicket(String plate, int hours) {
    IO.println(plate + ": " + parkingFee(hours) + " đồng");
}

void main() {
    printTicket("59-X1 123.45", 1);
    printTicket("51-F1 678.90", 4);
}
```

```output
59-X1 123.45: 5000 đồng
51-F1 678.90: 10000 đồng
```

Many other languages say function. Read `int parkingFee(int hours)` from the left:

| Part | Meaning |
| --- | --- |
| `int` | The method returns an `int` |
| `parkingFee` | The method's name |
| `int hours` | A parameter, data the method needs to receive. In `parkingFee(4)`, `hours` is 4 |

- `return` sends the result back to the caller, and the method ends right there, so no `else` is needed.
- `printTicket` takes two parameters, separated by a comma. It has no result to return, so it says `void`.

Methods can go before or after `main`. `void main()` is a method too, and Java calls it for you when the program starts.

## The missing return statement error in a method

**A method that declares an `int` result has to reach a `return` in every case.**

This method only handles stays of up to 2 hours:

```java fails
int parkingFee(int hours) {
    if (hours <= 2) {
        return 5_000;
    }
}

void main() {
    IO.println(parkingFee(1));
}
```

```output
error: missing return statement
```

With 4 hours it would reach its last `}` without running any `return`. One such case is enough for the compiler to report an error, even though you only call `parkingFee(1)`.

## The stack and the scope of variables in a method

**Each call gets its own area of memory, so variables with the same name in two methods do not affect each other.**

A bill of 40,000 plus a 5,000 tip. Step through and watch the `addTip()` box appear and disappear:

```java trace
int addTip(int bill) {
    int tip = 5_000;
    bill = bill + tip;
    return bill;
}

void main() {
    int bill = 40_000;
    int total = addTip(bill);
    IO.println("bill = " + bill);
    IO.println("total = " + total);
}
```

```output
bill = 40000
total = 45000
```

1. When `addTip` is called, the computer sets aside an area of memory (a stack frame) for its parameters and variables. The number 40,000 is copied in, and `main` pauses to wait.
2. The `bill` in `addTip` grows to 45,000, and the `bill` in `main` stays at 40,000.
3. At `return`, the 45,000 goes back to `main`. The frame of `addTip` is removed, including the variable `tip`.

The frames are piled on top of each other, so this memory is called the stack. The code that can use a variable is the variable's scope: a variable created in a method can be used only there.

Guess what this prints:

```java run
int addTip(int bill) {
    return bill + 5_000;
}

void main() {
    int bill = 40_000;
    addTip(bill);
    IO.println(bill);
}
```

```output
40000
```

The line `addTip(bill);` does not assign the result to a variable, so the 45,000 is discarded, and Java reports no error. To keep it, write `int total = addTip(bill);`.

## Your turn

Write a method that works out a delivery fee from the distance and the value of the order. Reading and printing are already there; you write only the method body.

## Check yourself

::::deep[Why move the fee calculation into a method when the program also works with everything in `main`?]
The calculation now lives in one place, so a price change is one edit. The name also says what the code does: `parkingFee(hours)` clearly works out a parking fee. And when you think a method is wrong, you can run it on its own.
::::

::::deep[What happens if `main` prints the variable `tip` that was created in `addTip`?]
It does not compile: `cannot find symbol`. `tip` is stored in the frame of `addTip`, so `main` cannot use it. If `main` needs that value, the method has to `return` it.
::::

::::deep[If a method is called three times, do its variables remember their values from the previous call?]
No. Every call gets a new frame and creates its variables again. The previous frame was removed when that call ended.
::::

## When an interviewer asks

:::interview[What happens in memory when a method is called?]{level=junior}
**A new stack frame is placed on the stack. It holds the parameters and local variables (those created in the method) of that call, and it is removed when the method ends.**

The values passed in are copied into the new frame, so reassigning a parameter does not change the caller's variable. Since every call takes up a frame, a method that keeps calling itself without stopping fills the stack, and the program stops with a `StackOverflowError`.
:::
