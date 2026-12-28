---
title: References and null
goal: Tell when two variables point to one object, and why NullPointerException happens.
minutes: 15
---

You copy Lan's wallet into another variable to try out a payment. Afterwards, Lan's real wallet has lost money too. Nothing reported an error, so this is hard to track down until you know what a variable really holds.

## In plain words

For `int`, `long`, `double`, `boolean` and `char`, a variable holds **the value itself**. These are called **primitive types**. For an object, a variable holds only a **reference**: directions to where the object sits in memory.

A reference is like a note with a street address. Copy the address onto a second note and you have two notes, but still one house. If somebody follows one note and paints the door, whoever follows the other note finds the new colour.

`null` is a blank note: the variable exists, but it does not lead to any object yet.

## Try it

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

`int b = a` copies the number, so `a` stays the same. `Wallet copy = lan` copies only the address, so `lan` and `copy` look at one wallet. A wallet is created only when `new Wallet()` runs. Here it runs once, so there is one wallet.

## Inside the machine

A running program has two areas of memory you should know:

- **Stack**: every running method has its own compartment for its variables. When the method ends, the compartment is thrown away.
- **Heap**: where objects live. An object is kept as long as the program can still reach it, starting from a variable in use.

Step through the lines and watch the `#` numbers. Two variables with the same `#` point to one object.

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

On `spend(copy, 30)`, Java **copies** what is inside the variable `copy` into the method's variable `wallet`. What is inside `copy` is an address, so `wallet` leads to the same wallet. That is why a method can change your object even though Java always passes a copy.

## Common mistakes

**Going through a `null` variable.** This error is very common, at work too:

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

A blank note leads to no house, so there is nothing to read. The message says it was trying to read `balance`. Work backwards and find where the variable before the dot should have been set. Adding `if (wallet != null)` everywhere only hides the mistake.

**Comparing two objects with `==`.** `==` asks "do both variables lead to the same object?", not "do they have the same contents?".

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

Both wallets hold 0, yet they are two different objects. `String` is an object too, which is why you learned to compare strings with `equals`.

## Your turn

A program works out a trial price for a customer. It damages the original order because two variables point to one object. Fix it so the original stays as it was.

## Check yourself

::::deep[After `Wallet b = a; b = new Wallet();`, does changing `b.balance` change `a`?]
No. The second statement gives `b` a new address while `a` keeps the old one. Reassigning a **variable** is different from changing the **object** it points to.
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

For a primitive type like `int`, that is the value itself. For an object, that is the reference, so the method can change what is inside the object but cannot make the caller's variable point elsewhere. Explaining that `wallet = new Wallet()` inside a method changes nothing outside shows that you really understand it.
:::
