---
title: Encapsulation
goal: Keep an object from ever reaching a wrong state, whoever calls it.
minutes: 15
---

This wallet holds 100,000 đồng. Somebody writes a line that takes out 500,000:

```java run
class Wallet {
    int balance = 100000;
}

void main() {
    Wallet wallet = new Wallet();
    wallet.balance = wallet.balance - 500000;
    IO.println(wallet.balance);
}
```

```output
-400000
```

A balance must not be negative, yet the program carries on without an error. If 20 places in the code take money out, you have to remember to add an `if` that checks the balance to all 20.

## A private field makes all code withdraw through withdraw()

**With `balance` set to `private`, every withdrawal has to go through `withdraw`, so the `if` is written only once.**

```java run
class Wallet {
    private int balance = 100000;

    public boolean withdraw(int amount) {
        if (amount <= 0 || amount > balance) {
            return false;
        }
        balance = balance - amount;
        return true;
    }

    public int getBalance() {
        return balance;
    }
}

void main() {
    Wallet wallet = new Wallet();
    IO.println(wallet.withdraw(500000));
    IO.println(wallet.withdraw(30000));
    IO.println(wallet.getBalance());
}
```

```output
false
true
70000
```

| In the code | Meaning |
| --- | --- |
| `private` before `balance` | Only code inside the class `Wallet` may read or change the field |
| `public` before the two methods | Code anywhere may call them |
| `getBalance` | Shows the balance but cannot change it; called a getter |
| `= 100000` | What every new wallet starts with |

The object keeps its data `private`, and outside code has to call the object's methods to change it. This is called encapsulation.

The caller has to check the returned value: `if (wallet.withdraw(500000)) { … }`. Otherwise a line that prints "Paid" right after it still runs, even though the wallet refused. In a few lessons you will meet exceptions, a way to report a failure that is harder to miss.

## The compiler rejects access to another class's private field

**Code in another class that reads or changes a `private` field does not compile, so the wrong program never runs.**

```java fails
class Wallet {
    private int balance = 100000;
}

class Main {
    void main() {
        Wallet wallet = new Wallet();
        wallet.balance = -400000;
    }
}
```

```output
error: balance has private access in Wallet
```

| Written in front | Which code can use it |
| --- | --- |
| `private` | The same class |
| Nothing | The same package |
| `public` | Anywhere |

Here `main` sits in its own `class Main`. If a file has a bare `void main()`, Java wraps the whole file in one big class, and code in there can still use each other's `private` fields. Real projects usually keep one class per file, so they do not run into this.

A package is a group of classes kept in one folder and named on the first line of the file, for example `package expensetracker;`. To be used from another package, a class must be `public` and be brought in with `import`. A one-file program does not need packages yet.

## A setter without checks defeats private

**A setter that assigns a value without checking lets the balance go negative again, even though the field is still `private`.**

While only `withdraw` changes `balance`, reading one class is enough to be sure it never drops below zero. Step through to see where the first withdrawal is stopped:

```java trace
class Wallet {
    private int balance = 100000;

    public boolean withdraw(int amount) {
        if (amount <= 0 || amount > balance) {
            return false;
        }
        balance = balance - amount;
        return true;
    }
}

void main() {
    Wallet wallet = new Wallet();
    boolean first = wallet.withdraw(500000);
    boolean second = wallet.withdraw(30000);
    IO.println(first + " " + second);
}
```

```output
false true
```

Add a method `setBalance`, and that is no longer true:

```java run
class Wallet {
    private int balance = 100000;

    public void setBalance(int balance) {
        this.balance = balance;
    }

    public int getBalance() {
        return balance;
    }
}

void main() {
    Wallet wallet = new Wallet();
    wallet.setBalance(-400000);
    IO.println(wallet.getBalance());
}
```

```output
-400000
```

`setBalance` is a setter, a method that assigns a new value to a field. Do not add one to every field out of habit. Name methods after what users really do, such as `withdraw` or `deposit`, and check the rule inside.

## Your turn

Write the withdraw method of an e-wallet with three rules. The wallet must refuse a bad withdrawal and leave the balance alone.

## Check yourself

::::deep[Why is a "wrong balance" bug quicker to find once the field is `private`?]
Only code inside `Wallet` can change `balance`. You read one class instead of searching the whole program.
::::

::::deep[A new rule says at most 5 million per withdrawal. How many places change?]
One, inside `withdraw`. The callers stay as they are, because they already receive `true` or `false`.
::::

::::deep[Should every field get a getter and a setter?]
No. Open up only what the outside really needs. A setter that checks nothing is almost the same as a `public` field.
::::

## When an interviewer asks

:::interview[What is encapsulation and why do we need it?]{level=junior}
**Encapsulation means an object guards its own data and allows changes only through methods that check the rules.**

The object cannot end up in a wrong state, and each rule lives in one place, so it is easy to change. Making fields `private` is not enough on its own. If every field gets a plain setter, the rules are bypassed again.
:::
