---
title: Methods
goal: Give a piece of code a name, pass data in and get a result out.
minutes: 15
---

Mr Tu's car park runs on a small program. The rule for the parking fee sits in three places in it: where the price is quoted, where the ticket is printed and where the day's takings are added up. When the price went up, somebody changed two of them and missed the third. As a result, the price on the ticket is different from the price in the books.

## Write a method with parameters and a return value

The fix is to write the fee rule in one place only and give it a name:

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

A named piece of code such as `parkingFee` is called a method. (Many other languages say function.) Wherever you need the fee, you write the method's name, which is known as calling the method. At the next price rise, there is one place to change in the whole program.

Read `int parkingFee(int hours)` from the left: this method returns an `int`, its name is `parkingFee`, and it needs to receive an `int` called `hours`. Data that a method needs to receive is called a parameter. When you call `parkingFee(4)`, `hours` is 4.

`return` sends the result back to the place that called the method, and the method ends right there. For a one-hour stay, the method runs `return 5_000;` and stops. It never reaches the two `return`s below, so no `else` is needed.

`printTicket` takes two parameters, separated by a comma. It only prints and has no result to return, so its return type is `void`, meaning "nothing".

You can write methods before or after `main`. `void main()`, the line you have been copying since the first lesson, is a method too: it is called `main`, takes nothing and returns nothing. It is special only because Java calls it for you when the program starts.

## The missing return statement error in a method

Suppose the fee method only handles stays of up to 2 hours:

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

The `int` at the front means the method must always return an `int`. With 4 hours, it would reach its last `}` without running any `return`. One such case is enough for the compiler to report an error, even though the program only ever calls `parkingFee(1)`.

## The stack and the scope of variables in a method

A bill of 40,000 plus a 5,000 tip. Both `main` and `addTip` have a variable named `bill`. Step through and watch the `addTip()` box appear and disappear. That box is the memory set aside for the method `addTip`:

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

Each time a method is called, the computer sets aside a separate area of memory, called a stack frame, for its parameters and variables. The number 40,000 is copied into the new frame, while `main` pauses on that line to wait for the result. The `bill` in `addTip` grows to 45,000 and the `bill` in `main` stays at 40,000, because they are two different places in memory that share a name. At `return`, the 45,000 goes back to `main` and the frame of `addTip` is removed, including the variable `tip`.

The frames are stacked on top of each other, newest on top, so the memory that holds them is called the stack. The part of the code that can use a variable is that variable's scope. A variable created in a method can be used only there, so two methods can have variables with the same name without affecting each other.

Using what you have just learned, guess what this prints:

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

The method did work out 45,000, but the line `addTip(bill);` does not assign the result to a variable, so it is discarded. To keep it, write `int total = addTip(bill);`. Java reports no error when you forget, so when a value does not change as you expect, check the line that calls the method first.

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
