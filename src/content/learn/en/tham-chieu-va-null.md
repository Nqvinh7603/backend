---
title: References and null
goal: Tell when two variables point to one object, and why NullPointerException happens.
minutes: 15
---

Lan's wallet holds 100 thousand. How much would be left after a 30 thousand bubble tea? It is only a trial, so you copy the wallet into another variable and subtract from the copy. Then you look at the real wallet: it has lost 30 thousand too.

No line reported an error. To make sense of this you have to know what a variable really holds.

## Copying a number, copying a wallet

Here are both kinds of copy side by side, one with an `int` and one with a `Wallet`:

```java run
class Wallet {
    String owner;
    int balance;
}

void main() {
    int a = 100;
    int b = a;
    b = b - 30;
    IO.println("a = " + a + ", b = " + b);

    Wallet lan = new Wallet();
    lan.owner = "Lan";
    lan.balance = 100;
    Wallet copy = lan;
    copy.balance = copy.balance - 30;
    IO.println("lan = " + lan.balance + ", copy = " + copy.balance);
}
```

```output
a = 100, b = 70
lan = 70, copy = 70
```

`int b = a` copies the number 100, and from then on `a` and `b` have nothing to do with each other. For `int`, `long`, `double`, `boolean` and `char` the variable holds the value itself. These are the primitive types.

A variable of an object type holds only an address that says where the object sits in memory. That address is called a reference. `Wallet copy = lan` writes the same address on a second piece of paper, and there is still one house. If somebody follows one note and paints the door, whoever arrives with the other note finds the new colour.

To count the wallets, count how many times `new Wallet()` runs. Here it runs once. So to try out a payment without touching the real wallet, you have to create a second one with `new` and copy the fields across.

## Handing the wallet to a method

The lesson on methods said that Java copies a value into the parameter, so a method cannot change your variable. Does that still hold for an object? Step through and watch the `#` numbers. Two variables with the same number point to one object.

```java trace
class Wallet {
    int balance;
}

void spend(Wallet wallet, int amount) {
    wallet.balance = wallet.balance - amount;
}

void main() {
    Wallet lan = new Wallet();
    lan.balance = 100;
    Wallet copy = lan;
    spend(copy, 30);
    IO.println(lan.balance);
}
```

```output
70
```

It is still a copy. But what sits in `copy` is an address, so the method's variable `wallet` receives a copy of the address and leads to the very same wallet. That is how the method can change what is inside.

The variables and the objects in the viewer live in two areas of memory. Variables are on the stack, where each running method has a compartment that is thrown away when the method ends. Objects are on the heap, and they are kept as long as the program can still reach them from a variable in use. When `spend` ends, its variable `wallet` disappears and the wallet itself stays.

## Two identical wallets

Both wallets hold 0. What does `==` say?

```java run
class Wallet {
    int balance;
}

void main() {
    Wallet first = new Wallet();
    Wallet second = new Wallet();
    Wallet third = first;
    IO.println(first == second);
    IO.println(first == third);
}
```

```output
false
true
```

`==` checks whether two notes carry the same address. It does not go inside to compare the furniture. `first` and `second` come from two separate `new`s, so they are two addresses. `String` is an object too, which is why you learned to compare strings with `equals`.

## A note with no address

A variable of an object type may not lead anywhere yet. That value is written `null`. Follow a blank note and you get this error, which people with years of experience still run into:

```java fails
class Wallet {
    int balance;
}

void main() {
    Wallet wallet = null;
    IO.println(wallet.balance);
}
```

```output
java.lang.NullPointerException
Cannot read field "balance"
```

The computer was about to read `balance` and found there was no object. Look at the variable before the dot, then work backwards to where it should have been set. A common reaction is to add `if (wallet != null)` until the error goes away. The program goes quiet, and the place that forgot to set the variable is still there.

## Your turn

A program works out a trial price for a customer. It damages the original order because two variables point to one object. Fix it so the original stays as it was.

## Check yourself

::::deep[After `Wallet b = a; b = new Wallet();`, does changing `b.balance` change `a`?]
No. The second statement gives `b` a new address while `a` keeps the old one. Reassigning a variable is different from changing the object it points to.
::::

::::deep[A method takes an `int` and adds 10 to it. Does the caller's variable change, and why?]
No. The method receives a copy of the number and changes only that copy. To get a result out, the method has to `return` it.
::::

::::deep[What happens to an object when no variable, field or array slot points to it any more?]
The program has no way to use it again. Java's garbage collector may now reclaim the memory, at a time it chooses; you do not delete it yourself.
::::

## When an interviewer asks

:::interview[Is Java pass-by-value or pass-by-reference?]{level=junior}
**Java is always pass-by-value: a method receives a copy of what is in the variable.**

For a primitive type like `int`, that is the value itself. For an object, that is the reference, so the method can change what is inside the object but cannot make the caller's variable point elsewhere. An example helps: after `wallet = new Wallet()` inside a method, the variable outside still points to the old wallet.
:::
