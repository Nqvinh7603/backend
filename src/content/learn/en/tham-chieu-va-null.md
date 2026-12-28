---
title: References and null
goal: Tell when two variables point to one object, and why NullPointerException happens.
minutes: 15
---

Lan's wallet holds 100 thousand, and Lan wants to know how much would be left after a 30 thousand bubble tea. It is only a trial, so you assign the wallet to another variable and subtract from that one. Then you look at the real wallet: it has lost 30 thousand too.

No line reported an error. To understand why, you have to know what a variable really contains.

## Assigning an int copies the value, an object the reference

Here are both assignments side by side, one with an `int` and one with a `Wallet`:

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

`int b = a` copies the number 100, and from then on `a` and `b` are independent. For `int`, `long`, `double`, `boolean` and `char` the variable contains the value itself. These are called primitive types.

A variable of an object type contains only a reference: information that says where the object sits in memory, much like an address. `Wallet copy = lan` copies that reference into `copy`, and there is still only one `Wallet` object. Both variables point to it, so after you change `balance` through `copy`, reading it through `lan` gives the new number.

To know how many `Wallet` objects there are, count how many times `new Wallet()` runs. Here it runs once. So to try out a payment without changing the real wallet, you have to create a second one with `new` and copy the fields across.

## Passing an object to a method passes a copy of the reference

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

Java still copies the value into the parameter. But the value in `copy` is a reference, so the method's variable `wallet` receives a copy of that reference and points to the same object. That is how the method can change the `balance` inside the wallet.

The variables and the objects in the viewer live in two areas of memory. Variables are on the stack, where each running method has its own section that is discarded when the method ends. Objects are on the heap, and they are kept as long as the program can still reach them from a variable in use. When `spend` ends, its variable `wallet` disappears and the wallet object stays.

## The == operator compares the references of two objects

Create two wallets that both hold 0 and compare them with `==`:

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

`==` checks whether two variables point to the same object. It does not compare the fields inside. `first` and `second` come from two separate `new`s, so they are different objects even though their balances are equal. `String` is an object too, which is why you learned to compare strings with `equals`.

## Null variables and NullPointerException

A variable of an object type may point to no object at all. That value is written `null`. Read a field or call a method through a variable that is `null` and you get this error, which people with years of experience still run into:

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

The message says the program was about to read `balance` and there was no object to read it from. Look at the variable before the dot, then work backwards to where it should have been set. A common reaction is to add `if (wallet != null)` until the error goes away. The error no longer shows, but the place that forgot to set the variable is still not fixed.

## Your turn

A program works out a trial price for a customer. It changes the original order by mistake because two variables point to one object. Fix it so the original stays as it was.

## Check yourself

::::deep[After `Wallet b = a; b = new Wallet();`, does changing `b.balance` change `a`?]
No. The second statement makes `b` point to a new object while `a` still points to the old one. Reassigning a variable is different from changing the object it points to.
::::

::::deep[A method takes an `int` and adds 10 to it. Does the caller's variable change, and why?]
No. The method receives a copy of the number and changes only that copy. To get a result out, the method has to `return` it.
::::

::::deep[What happens to an object when no variable, field or array slot points to it any more?]
The program has no way to use it again. Java's garbage collector may now reclaim the memory, at a time it chooses; you do not delete it yourself.
::::

## When an interviewer asks

:::interview[Is Java pass-by-value or pass-by-reference?]{level=junior}
**Java is always pass-by-value: a method receives a copy of the value in the variable.**

For a primitive type like `int`, that is the number itself. For an object, that is the reference, so the method can change what is inside the object but cannot make the caller's variable point to another object. An example helps: after `wallet = new Wallet()` inside a method, the variable outside still points to the old wallet.
:::
