---
title: References and null
goal: Tell when two variables point to one object, and why NullPointerException happens.
minutes: 15
---

Lan has 100 thousand in a wallet. You assign that wallet to another variable to try out buying a 30 thousand bubble tea. Afterwards Lan's real wallet has lost 30 thousand too, and no line reported an error.

## Assigning an int copies the value, an object the reference

**An `int` variable contains the number itself. An object variable contains only the address of the object.**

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

| Statement | What is copied | If you change the new variable, the old one |
| --- | --- | --- |
| `int b = a` | The number 100 | Stays the same |
| `Wallet copy = lan` | The reference, meaning the address of the object | Changes too |

`new Wallet()` runs only once, so there is only one wallet. To try out a payment without touching the real wallet, create a second one with `new` and copy each field across.

`int`, `long`, `double`, `boolean` and `char` contain the value directly. They are called primitive types.

## Passing an object to a method passes a copy of the reference

**A method receives a copy of the address, so it can still change the original object.**

Step through and watch the `#` numbers. Two variables with the same number point to one object.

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

| Memory area | What it contains | When the method `spend` ends |
| --- | --- | --- |
| Stack | The variables of each method | The variable `wallet` is gone |
| Heap | Objects | The wallet object is still there, because `lan` points to it |

## The == operator compares the references of two objects

**`==` asks "is this the same object?" and does not compare the fields inside.**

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

`first` and `second` come from two separate `new`s, so they are different even though both balances are 0. `String` is an object too, so strings have to be compared with `equals`.

## Null variables and NullPointerException

**`null` means the variable does not point to any object yet. Read a field through it and the program stops.**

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

1. Look at the variable before the dot, here `wallet`.
2. Work backwards to where it should have been set.
3. Fix the place that forgot to set it. Adding `if (wallet != null)` only stops the error from showing.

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
