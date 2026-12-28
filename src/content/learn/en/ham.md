---
title: Methods
goal: Give a piece of code a name, pass data in and get a result out.
minutes: 15
---

Mr Tu's car park runs on a small program. The rule for the parking fee sits in three places in it: where the price is quoted, where the ticket is printed and where the day's takings are added up. When the price went up, somebody changed two of them and missed the third. Now the ticket says one price and the books say another.

## Write it once, call it anywhere

Move the rule out and give it a name:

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

A named piece of code such as `parkingFee` is called a method. (Many other languages say function.) Wherever you need the fee, you call it by name. At the next price rise, there is one place to change in the whole program.

Read `int parkingFee(int hours)` from the left: this method gives back an `int`, its name is `parkingFee`, and to do its work it has to be given an `int` called `hours`. Something that has to be passed in is a parameter. When you call `parkingFee(4)`, `hours` is 4.

`return` hands the result back to the caller, and the method ends right there. A one-hour stay reaches `return 5_000;` and is done, so it never gets to the two `return`s below, and no `else` is needed.

`printTicket` takes two parameters, separated by a comma. It prints and hands nothing back, so its return type is `void`, meaning "nothing".

Methods sit next to `main`, before or after it. And look again at `void main()`, the line you have been copying since the first lesson. It is a method too: called `main`, takes nothing, gives back nothing. All that makes it special is that Java calls it for you when the program starts.

## A promised number has to arrive

Suppose the fee method only takes care of short stays:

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

The `int` at the front is a promise. With 4 hours, the method would reach its last `}` with nothing in hand to give back. The compiler sees that such a path exists and refuses, even though the program only ever calls `parkingFee(1)`.

## Two variables called bill

A bill of 40,000 plus a 5,000 tip. Both `main` and `addTip` have a variable named `bill`. Step through and watch the `addTip()` compartment appear and disappear:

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

Each time a method is called, the computer opens a separate compartment of memory for its parameters and variables. The number 40,000 is copied into the new compartment while `main` waits on that line. The `bill` in `addTip` grows to 45,000 and the `bill` in `main` stays at 40,000, because they are two different places in memory that share a name. At `return`, the 45,000 is handed back and the whole compartment is thrown away, `tip` included.

The compartments pile up, newest on top, so this area of memory is called the stack. The part of the code that can see a variable is that variable's scope. A variable created in a method is visible only there, which is why you can name things freely without bumping into other methods.

Knowing that, guess what this prints before you look:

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

The method did work out 45,000, but the line `addTip(bill);` stores the result nowhere, so it is lost. To keep it, write `int total = addTip(bill);`. Java gives no warning when you forget, so when a number refuses to change, check the line that calls the method first.

## Your turn

Write a method that works out a delivery fee from the distance and the value of the order. Reading and printing are already there; you write only the method body.

## Check yourself

::::deep[Why move the fee calculation into a method when the program also works with everything in `main`?]
The calculation now lives in one place, so a price change is one edit. The name explains the code: `parkingFee(hours)` reads like a sentence. And when you suspect a method, you can try it on its own.
::::

::::deep[What happens if `main` prints the variable `tip` that was created in `addTip`?]
It does not compile: `cannot find symbol`. `tip` lives in the compartment of `addTip`, where `main` cannot see it. If you need a value outside, the method has to `return` it.
::::

::::deep[If a method is called three times, do its variables remember their values from the previous call?]
No. Every call gets a new compartment and creates its variables again. The previous compartment was discarded when that call ended.
::::

## When an interviewer asks

:::interview[What happens in memory when a method is called?]{level=junior}
**A new compartment (a stack frame) is placed on the stack. It holds the parameters and variables of that call, and it is removed when the method ends.**

The values passed in are copied into the new compartment, so reassigning a parameter does not change the caller's variable. Since every call takes a compartment, a method that keeps calling itself without stopping fills the stack, and the program stops with a `StackOverflowError`.
:::
